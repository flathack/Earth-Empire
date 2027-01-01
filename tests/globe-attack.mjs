// Feed the exact contact view and accepted order from the Rust server test.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {launch} from '../tools/bench/launch.js'

const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const out=resolve('build/planet-atlas')
await mkdir(out,{recursive:true})
const capture=resolve(out,'attack.json')
execFileSync('cargo',['test','--locked','-p','earth-server','--bin','earth-web','visible_group_target_uses_one_command'],{
  env:{...process.env,EARTH_ATTACK_FIXTURE:capture},stdio:'inherit'
})
const {config,before,after,command}=JSON.parse(await readFile(capture))
const {unit_ids,target_id}=command.AttackGroup
const browser=await launch(process.env.GPU?'hardware':'software')
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[],orders=[]
  async function expectOrders(count){
    const end=Date.now()+10000
    while(orders.length<count&&Date.now()<end)await page.waitForTimeout(20)
    assert.equal(orders.length,count)
  }
  page.on('pageerror',err=>errors.push(err.message))
  await page.routeWebSocket('**/planet-match',ws=>ws.onMessage(raw=>{
    const packet=JSON.parse(raw)
    if(packet.v){
      ws.send(JSON.stringify(config))
      ws.send(JSON.stringify(before))
    }else{
      orders.push(packet)
      ws.send(JSON.stringify(after))
    }
  }))
  await page.goto(base+'/planet.html?seed=42&startEpoch=15#host')
  await page.selectOption('#unit',String(unit_ids[0]))
  await page.click('#squad')
  const target=page.locator('#contacts [data-contact="'+target_id+'"]')
  const rect=await target.boundingBox()
  await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2,{button:'right'})
  await page.waitForSelector('#contacts .enemy.attackTarget')
  assert.deepEqual(orders,[command])
  // Target is ten metres ahead of the leader in the 80 m tactical view.
  const map=await page.locator('#localMap').boundingBox()
  await page.mouse.click(map.x+map.width/2,map.y+map.height*.375,{button:'right'})
  await expectOrders(2)
  assert.equal(await page.locator('#contacts .selected').count(),2)
  await page.screenshot({path:out+'/attack.jpg'})
  assert.deepEqual(orders,[command,command])
  await page.keyboard.press('Escape')
  await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2,{button:'right'})
  await expectOrders(3)
  assert.deepEqual(orders.at(-1),{Attack:{unit_id:unit_ids[0],target_id}})
  assert.deepEqual(errors,[])
  console.log('Globe and tactical attack orders match Rust, including single-unit fallback')
}finally{await browser.close()}
