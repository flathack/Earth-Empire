import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const dir='build/ram'
await mkdir(dir,{recursive:true})
async function run(profile,startEpoch,unit){
  const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
  const url=origin+'/?profile='+profile+'&stock=deathmatch&startEpoch='+startEpoch+'&frameProbe=1&room=ram-'+Date.now()
  const errors=[],games=[],pages=[],impacts=[]
  for(const seat of [0,1]){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    pages.push(page)
    page.setDefaultTimeout(7500)
    await page.addInitScript(installPilot)
    await page.addInitScript(lang=>localStorage.setItem('language',lang),profile==='EE'?'de':'en')
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',s=>s.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type==='state'){
        games[seat]=packet.game
        const shot=packet.game.entities.find(e=>e.unit===unit)?.shot
        if(!seat&&shot)impacts.push(shot.tick)
      }
    }))
    await page.goto(url)
    await page.waitForFunction(()=>window.pilotReady,null,{timeout:30000})
  }
  const [a,b]=pages
  const shot=name=>a.screenshot({path:dir+'/'+profile+'-'+name+'.jpg',quality:92})
  const site=()=>games[0]?.entities.find(e=>e.type==='siege')
  const ram=()=>games[0]?.entities.find(e=>e.unit===unit)
  const wall=i=>games[i]?.entities.find(e=>e.type==='wall')
  async function wait(fn,ms=18000){
    const end=Date.now()+ms
    while(!fn()){
      assert.deepEqual(errors,[])
      if(Date.now()>end)throw Error('Timeout '+fn)
      await a.waitForTimeout(80)
    }
  }
  try{
    await wait(()=>games[0]&&games[1])
    await a.waitForTimeout(1000)
    await a.mouse.move(794,412)
    await a.mouse.down()
    await a.mouse.move(984,513,{steps:6})
    await a.mouse.up()
    await a.click('[data-command=siege]')
    await a.mouse.click(489,536)
    await wait(()=>site(),3000)
    await b.evaluate(()=>window.play([{type:'build',ids:[27,28,29,30],kind:'wall',x:-13,z:7}]))
    await wait(()=>!site().buildLeft)
    await a.mouse.click(489,536)
    await a.click('[data-command=soldier][data-unit="'+unit+'"]')
    await wait(()=>site().queue.length)
    await a.reload()
    await wait(()=>ram()&&wall(0)&&!wall(0).buildLeft)
    await shot('workshop')
    const hp=wall(0).hp
    await a.evaluate(cmd=>window.play([cmd]),{type:'attack',ids:[ram().id],target:wall(0).id})
    await wait(()=>wall(0)?.hp<hp)
    await shot('strike')
    await wait(()=>!wall(1)&&!wall(0))
    assert.ok(impacts.length>=2)
    assert.ok(impacts.slice(1).every((v,i)=>v-impacts[i]===8))
    const map=a.locator('#map'),box=await map.boundingBox()
    await map.click({position:{x:box.width*(.5+(ram().x+site().x)/200),y:box.height*(.5+(ram().z+site().z)/200)}})
    await a.mouse.move(960,540)
    await a.mouse.wheel(0,-1100)
    await a.waitForTimeout(1000)
    const fps=await a.evaluate(async()=>{
      const world=document.querySelector('#world'),start=performance.now()
      let frames=0
      const draw=()=>frames++
      world.addEventListener('earth-render',draw)
      await new Promise(resolve=>setTimeout(resolve,3000))
      world.removeEventListener('earth-render',draw)
      return frames*1000/(performance.now()-start)
    })
    await shot('close')
    assert.deepEqual(errors,[])
    console.log(profile,fps.toFixed(1),unit,site().x,site().z,hp,impacts,ram().hp,browser.version())
  }catch(error){
    console.error(errors,site(),ram(),wall(1))
    await shot('failure')
    throw error
  }finally{for(const p of pages)await p.close()}
}
try{
  await run('EE',4,'ram')
  await run('AoC',6,'heavy-ram')
}finally{await browser.close()}
