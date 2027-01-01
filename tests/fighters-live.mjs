import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const stinger=process.env.STINGER==='1',profile=process.env.PROFILE??'AoC'
const errors=[],states=[],pages=[],room='fighters-'+profile+'-'+Date.now()
const shots=[]
const find=(i,owner,type)=>states[i]?.entities.find(e=>e.type===type&&e.owner===owner)
const send=(i,cmd)=>pages[i].evaluate(cmd=>window.play([cmd]),cmd)
async function wait(condition){
  const limit=Date.now()+60000
  while(!condition()){
    assert.deepEqual(errors,[])
    if(Date.now()>limit)throw Error('Timeout '+condition)
    await new Promise(resolve=>setTimeout(resolve,100))
  }
}
try{
  await mkdir('build/hud',{recursive:true})
  for(const i of [0,1]){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    pages.push(page)
    await page.addInitScript(installPilot)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='state'){
        states[i]=packet.game
        const shot=states[i].entities.find(e=>e.unit==='stinger')?.shot
        if(!i&&shot?.air)shots.push(shot)
      }
      if(packet.type==='error')errors.push(packet.message)
    }))
    await page.goto(origin+'/?profile='+profile+'&stock=deathmatch&startEpoch=12&room='+room+'&lang='+(i?'en':'de'))
    await wait(()=>states[i]?.tick>0)
    const ids=states[i].entities.filter(e=>e.type==='villager'&&e.owner===i).map(e=>e.id)
    await send(i,{type:'build',ids,kind:'airfield',x:i?20.54213:-20.54213,z:i?-8.95762:8.95762})
  }
  const base=i=>find(i,i,'airfield')
  const plane=i=>states[i]?.flight?.planes[0]
  await Promise.all(pages.map(async(_,i)=>{
    await wait(()=>base(i)?.buildLeft===0)
    await send(i,{type:'train',ids:[base(i).id],kind:'fighter'})
    await wait(()=>plane(i)?.phase==='Hangar')
    assert.equal(states[i].flight.owner,i)
    assert.equal(states[i].wings,undefined)
    assert.deepEqual(states[i].aircraft,[])
    assert.equal(find(i,1-i,'airfield'),undefined)
  }))
  if(stinger){
    const soldier=()=>states[0]?.entities.find(e=>e.unit==='stinger'&&e.owner===0)
    await send(0,{type:'train',kind:'stinger',ids:[find(0,0,'barracks').id]})
    await wait(()=>soldier()&&!soldier().order)
    assert.equal(states[0].airDefense,1)
    assert.equal(states[1].airDefense,undefined)
    assert.equal(shots.length,0)
    const {x,z}=soldier()
    await pages[0].bringToFront()
    await pages[0].locator('#map').click({position:{x:172*(.5+x/100),y:172*(.5+z/100)}})
    await send(1,{type:'dispatch',ids:[base(1).id],plane:0,x,z})
    await wait(()=>shots.length>=1)
    const frames=pages[0].evaluate(async()=>{
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const start=await frame()
      let end=start,n=0
      while(end-start<1000){end=await frame();n++}
      const gl=document.createElement('canvas').getContext('webgl2')
      const ext=gl?.getExtension('WEBGL_debug_renderer_info')
      return {fps:1000*n/(end-start),renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)}
    })
    await wait(()=>shots.length>=2)
    assert.equal(shots[1].tick-shots[0].tick,8)
    assert.ok(shots.every(s=>Math.hypot(s.x-x,s.z-z)<=6))
    assert.deepEqual(Object.keys(shots[0]).sort(),['air','tick','x','z'])
    await wait(()=>plane(1)?.hp===315)
    await pages[0].screenshot({path:'build/hud/stinger-'+profile+'.jpg',quality:94})
    console.log(profile,await frames)
    states[0]=undefined
    await pages[0].reload()
    await wait(()=>soldier()&&states[0].tick>shots[1].tick)
    await wait(()=>!plane(1)&&states[0].aircraft.length===0)
    assert.equal(plane(0).phase,'Hangar')
    assert.deepEqual(errors,[])
    console.log(room,'ground defense, damage, shot visibility, rejoin and loss verified')
  }else{
    await Promise.all(pages.map((_,i)=>send(i,{type:'dispatch',ids:[base(i).id],plane:0,x:0,z:0})))
    await wait(()=>states.every(s=>s.aircraft.length===1))
    await wait(()=>states.every(s=>s.aircraft.length===2))
    for(const [i,s] of states.entries()){
      const enemy=s.aircraft.find(p=>p.owner!==i)
      assert.ok(enemy&&!('home' in enemy)&&!('fuel' in enemy)&&!('destination' in enemy))
    }
    await wait(()=>states.every(s=>s.aircraft.some(p=>p.shot)))
    await Promise.all(pages.map((_,i)=>send(i,{type:'recall',ids:[base(i).id],plane:0})))
    await wait(()=>states.every((_,i)=>plane(i)?.phase==='Return'))
    states[0]=undefined
    await pages[0].reload()
    await wait(()=>plane(0)?.phase==='Hangar'&&plane(1)?.phase==='Hangar')
    for(const [i,s] of states.entries()){
      assert.deepEqual(s.aircraft,[])
      assert.equal(plane(i).home,base(i).id)
    }
    assert.deepEqual(errors,[])
    console.log(room,'two independent hangars, contact, interception and reunion verified')
  }
}catch(error){
  console.error(errors,states.map(s=>[s?.tick,s?.flight,s?.aircraft]))
  throw error
}finally{await browser.close()}
