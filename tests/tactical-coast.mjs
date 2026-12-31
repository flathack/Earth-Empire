import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'

// Public commands and filtered views. Occupy the original stop with a fishing
// boat and reconnect while the other vessel is sailing or waiting for it.
const profile=process.env.PROFILE||'EE',action=process.env.ACTION||'attack'
assert.ok(['attack','land','wait','pier','cross'].includes(action))
const attack=action==='attack',pier=action==='pier',cross=action==='cross'
const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const url=origin+'/?room=tactical-'+action+'-'+profile+'-'+Date.now()+'&profile='+profile+
  '&mapType=generated&terrainKind=1&mapSize=2&seed=42&speed=2&stock=deathmatch&startEpoch=13'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const pages=[],views=[],errors=[]
let gap=Infinity
const own=(i,type)=>views[i]?.entities.find(e=>e.owner===i&&e.type===type)
const ship=()=>views[0].entities.find(e=>e.owner===0&&(e.transport||e.warRaft))
const send=(i,cmd)=>pages[i].evaluate(cmd=>window.play([cmd]),cmd)
async function wait(done){
  const limit=Date.now()+45000
  while(!done()){
    assert.deepEqual(errors,[])
    if(Date.now()>limit)throw Error('Timeout '+done+' '+views.map(g=>g.tick))
    await pages[0].waitForTimeout(50)
  }
}
try{
  for(const seat of attack||pier||cross?[0,1]:[0]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    pages.push(page)
    await page.addInitScript(installPilot)
    page.on('pageerror',err=>errors.push(err.message))
    let active
    page.on('websocket',socket=>{
      active=socket
      socket.on('framereceived',({payload})=>{
        if(active!==socket)return
        const packet=JSON.parse(payload)
        if(packet.type==='error')errors.push(packet.message)
        if(packet.type!=='state')return
        views[seat]=packet.game
        if(cross&&seat===0){
          const a=own(0,'boat'),b=views[0].entities.find(e=>e.owner===1&&e.type==='boat')
          if(a&&b)gap=Math.min(gap,Math.hypot(a.x-b.x,a.z-b.z))
        }
        if(pier&&seat===0&&own(0,'boat')&&own(1,'dock')){
          const b=own(0,'boat'),d=own(1,'dock')
          gap=Math.min(gap,Math.hypot(b.x-d.x,b.z-d.z))
        }
        if(seat===0&&ship()){
          const b=own(0,'boat')
          gap=Math.min(gap,Math.hypot(ship().x-b.x,ship().z-b.z))
        }
      })
    })
    await page.goto(url)
    await page.waitForFunction(()=>window.pilotReady)
    await wait(()=>views[seat]?.tick>0)
    assert.equal(views[seat].shoreSites,7)
    await send(seat,{type:'build',ids:[seat?27:3],kind:'dock',x:seat?40:-52.65,z:4.78})
  }
  for(const i of pages.keys()){
    await wait(()=>own(i,'dock')?.buildLeft===0)
    if(!pier||!i)await send(i,{type:'train',kind:'boat',ids:[own(i,'dock').id]})
  }
  if(cross){
    await wait(()=>own(0,'boat')&&own(1,'boat'))
    const move=(i,x)=>send(i,{type:'move',ids:[own(i,'boat').id],x,z:4.78})
    await Promise.all([move(0,26),move(1,-46.4)])
    await wait(()=>own(0,'boat').x===26&&own(1,'boat').x===-46.4)
    assert.ok(gap>=3.32-1e-8&&gap<12,String(gap))
    await send(0,{type:'train',kind:'boat',ids:[own(0,'dock').id]})
    await wait(()=>own(0,'dock').queue[0]?.left===1)
    const tick=views[0].tick
    await pages[0].reload()
    await pages[0].waitForFunction(()=>window.pilotReady)
    await wait(()=>views[0].tick>tick+4)
    assert.equal(own(0,'dock').queue[0]?.left,1)
    await move(1,-28)
    const boats=()=>views[0].entities.filter(e=>e.type==='boat'&&e.owner===0)
    await wait(()=>boats().length===2)
    assert.equal(own(0,'dock').queue.length,0)
    assert.deepEqual(errors,[])
    console.log(profile,action,{tick,finish:views[0].tick,gap})
  }else if(pier){
    await wait(()=>own(0,'boat'))
    const dock=own(1,'dock'),ids=[own(0,'boat').id]
    const seen=()=>views[0].entities.some(e=>e.id===dock.id&&!e.remembered)
    assert.equal(seen(),false)
    await send(0,{type:'move',ids,x:36,z:-5})
    await wait(()=>own(0,'boat').x>0)
    assert.equal(seen(),false)
    const tick=views[0].tick
    await pages[0].reload()
    await pages[0].waitForFunction(()=>window.pilotReady)
    await wait(()=>views[0].tick>tick&&own(0,'boat').x===36)
    assert.ok(seen())
    await send(0,{type:'move',ids,x:37,z:10})
    await wait(()=>own(0,'boat').z===10)
    assert.equal(own(0,'boat').x,37)
    assert.ok(gap>=4.7&&gap<5.5,String(gap))
    assert.deepEqual(errors,[])
    console.log(profile,action,{tick,finish:views[0].tick,gap})
  }else{
    const [x,z]={attack:[-21.5,4.702171558597986],land:[-37.65286404500042,24.76393202250021],
      wait:[-26.4820664196619,35.7770664196619]}[action]
    await wait(()=>own(0,'boat'))
    const blocker=own(0,'boat').id
    await send(0,{type:'move',ids:[blocker],x,z})
    if(attack){
      await wait(()=>own(1,'boat'))
      await send(1,{type:'move',ids:[own(1,'boat').id],x:-18,z:4.78})
    }
    await wait(()=>own(0,'boat').x===x&&(!attack||own(1,'boat').x===-18))
    await send(0,{type:'train',kind:attack?'warRaft':'transport',ids:[own(0,'dock').id]})
    await wait(()=>ship())
    const ids=[ship().id]
    const beach=action==='wait'?{x:-30.724,z:40.019}:{x:-42.125,z:27}
    if(!attack){
      await send(0,{type:'board',ids:[3],target:ship().id})
      await wait(()=>ship().passengers.length===1)
    }
    await send(0,attack?{type:'attack',ids,target:own(1,'boat').id}:{type:'land',ids,...beach})
    await wait(()=>action==='wait'?ship().order?.retryAt:ship().order?.portX!==undefined)
    const tick=views[0].tick
    await pages[0].reload()
    await pages[0].waitForFunction(()=>window.pilotReady)
    await wait(()=>views[0].tick>tick)
    if(action==='wait'){
      assert.equal(ship().passengers.length,1)
      await send(0,{type:'move',ids:[blocker],x:-18,z:4.78})
    }
    if(attack)await wait(()=>own(1,'boat')?.hp<own(1,'boat')?.maxHp)
    else{
      await wait(()=>ship().passengers.length===0)
      const worker=views[0].entities.find(e=>e.id===3)
      assert.deepEqual([worker.x,worker.z],[beach.x,beach.z])
    }
    assert.ok(Number.isFinite(gap)&&gap>=4.51-1e-8,String(gap))
    assert.deepEqual(errors,[])
    console.log(profile,action,{tick,finish:views[0].tick,gap})
  }
}finally{await browser.close()}
