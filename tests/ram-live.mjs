import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const guns=process.argv.includes('--guns')
const launchers=guns||process.argv.includes('--launchers')
const dir=guns?'build/guns':launchers?'build/launchers':'build/ram'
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
        const machine=packet.game.entities.find(e=>e.unit===unit)
        // The last direct blow removes the target, so the filtered packet
        // omits shot. Its owner still sees the cooldown restart on that tick.
        const shot=machine?.shot??(!launchers&&machine?.cooldown===8?{tick:packet.game.tick}:null)
        if(!seat&&shot&&impacts.at(-1)!==shot.tick)impacts.push(shot.tick)
      }
    }))
    await page.goto(url)
    await page.waitForFunction(()=>window.pilotReady,null,{timeout:30000})
  }
  const [a,b]=pages
  const shot=name=>a.screenshot({path:dir+'/'+(launchers?unit:profile)+'-'+name+'.jpg',quality:92})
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
    if(launchers){
      await a.evaluate(cmd=>window.play([cmd]),{type:'move',ids:[ram().id],x:-16,z:10})
      await wait(()=>Math.hypot(ram().x+16,ram().z-10)<.4)
    }
    const hp=wall(0).hp
    await a.evaluate(cmd=>window.play([cmd]),{type:'attack',ids:[ram().id],target:wall(0).id})
    await wait(()=>impacts.length>0)
    await shot('strike')
    await wait(()=>!wall(1)&&!wall(0),45000)
    const [damage,interval]=({
      basilisk:[508,16],'bronze-cannon':[90,20],artillery:[612,24],hercules:[31,8],paladin:[1530,16],
      catapult:[298,16],trebuchet:[525,16],'stone-thrower':[65,20],ballista:[75,20],ram:[125,8],'heavy-ram':[200,8]})[unit]
    assert.equal(impacts.length,Math.ceil(hp/damage))
    assert.ok(impacts.slice(1).every((v,i)=>v-impacts[i]===interval))
    const map=a.locator('#map'),box=await map.boundingBox()
    const focus=launchers?ram():site()
    await map.click({position:{x:box.width*(.5+(ram().x+focus.x)/200),y:box.height*(.5+(ram().z+focus.z)/200)}})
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
  if(guns){
    for(const [profile,epoch,unit] of [['EE',7,'basilisk'],['AoC',9,'bronze-cannon'],['EE',10,'artillery'],['AoC',15,'hercules'],['EE',13,'paladin']]){
      if(!process.env.PROFILE||process.env.PROFILE===profile)await run(profile,epoch,unit)
    }
  }else if(launchers){
    for(const [profile,epoch,unit] of [['EE',4,'catapult'],['AoC',6,'trebuchet'],['EE',4,'stone-thrower'],['AoC',6,'ballista']]){
      if(!process.env.PROFILE||process.env.PROFILE===profile)await run(profile,epoch,unit)
    }
  }else{
    await run('EE',4,'ram')
    await run('AoC',6,'heavy-ram')
  }
}finally{await browser.close()}
