import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.GPU?['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
    ['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
await mkdir('build/foraging',{recursive:true})
try{
  for(const [profile,lang,label,effect] of [['EE','de',/^Feuersteinmesser/,'Jagd und Sammeln'],
    ['AoC','en',/^Flint knives/,'Hunting and gathering']]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
    const errors=[]
    let game
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='state')game=packet.game
      if(packet.type==='error')errors.push(packet.message)
    }))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+
      '/?room=forage-'+profile+'-'+Date.now()+'&profile='+profile+'&startEpoch=3'+(process.env.LITE?'&lite=1&fps=1':''))
    const button=page.getByRole('button',{name:label})
    await button.waitFor({timeout:15000})
    assert.ok((await button.getAttribute('title')).includes(effect+' · −15 %'))
    assert.equal(game.foraging,1)
    const food=game.players[0].food
    await page.screenshot({path:'build/foraging/'+profile+'.png'})
    await button.click()
    for(let i=0;i<150&&!game.players[0].tech.includes('flintTools');i++)await delay(100)
    assert.equal(game.players[0].food,food-75)
    assert.equal(game.players[0].tech.filter(id=>id==='flintTools').length,1)
    await button.waitFor({state:'detached',timeout:3000})
    assert.deepEqual(errors,[])
    console.log(profile,lang,'wild food research completed',game.tick)
    await page.close()
  }
}finally{await browser.close()}
