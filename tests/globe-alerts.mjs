import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {launch} from '../tools/bench/launch.js'

const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const out=resolve('build/planet-atlas')
await mkdir(out,{recursive:true})
const capture=resolve(out,'alerts.json')
execFileSync('cargo',['test','--locked','-p','earth-server','--bin','earth-web','remote_attack_warns'],{
  env:{...process.env,EARTH_ALERT_FIXTURE:capture},stdio:'inherit'
})
const {config,before,alert,home}=JSON.parse(await readFile(capture))
const browser=await launch(process.env.GPU?'hardware':'software')
try{
  for(const [lang,width,height] of [['de',1440,900],['en',390,844]]){
    const page=await browser.newPage({viewport:{width,height}})
    const errors=[],orders=[]
    page.on('pageerror',err=>errors.push(err.message))
    let feed
    await page.routeWebSocket('**/planet-match',ws=>ws.onMessage(raw=>{
      const packet=JSON.parse(raw)
      if(packet.v){
        feed=data=>ws.send(JSON.stringify(data))
        feed(config)
        feed(before)
      }else{
        orders.push(packet)
        feed(home)
      }
    }))
    await page.goto(base+'/planet.html?seed=42&startEpoch=15&lang='+lang+'#host')
    await page.waitForSelector('#controls')
    const warning=page.locator('#attackAlerts button:visible')
    assert.equal(await warning.count(),0)
    feed(alert)
    await warning.waitFor()
    assert.equal(await page.inputValue('#orbit'),'1')
    assert.match(await warning.innerText(),lang==='de'?/Angriff · Heimatplanet/:/Under attack · Home planet/)
    assert.equal(await page.locator('#contacts .enemy').count(),0)
    assert.deepEqual(orders,[])
    await page.screenshot({path:out+'/alert-'+lang+'.jpg'})
    await warning.click()
    await page.waitForFunction(()=>document.querySelector('#orbit').value==='0')
    assert.equal(await warning.count(),0)
    assert.equal(await page.locator('#contacts .selected').count(),0)
    assert.deepEqual(orders,[{SetCamera:{body_id:0}}])
    assert.deepEqual(errors,[])
    await page.close()
  }
  console.log('Private attack alerts, explicit camera jump and lethal hit fallback passed')
}finally{await browser.close()}
