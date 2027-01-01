import assert from 'node:assert/strict'
import {chromium} from 'playwright'

const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const owner=await browser.newPage()
  const watcher=await browser.newPage()
  await owner.goto(origin+'/health')
  const invite=await owner.evaluate(async()=>{
    const {kernel:k,floatView}=await import('/kernel.js')
    const config={id:1,radius:384,seed:2,seat:7,live:true}
    const pose=floatView(k.globe_camps(1,384,2,8),8*175).slice(7*175,7*175+6)
    const land=Array.from(floatView(k.globe_step(1,384,...pose,0,275),3))
    const socket=new WebSocket('/district')
    const frames=[]
    const send=job=>socket.send(JSON.stringify({id:1,seat:7,...job}))
    const plan=()=>send({worker:5,destination:{land}})
    Object.assign(window,{framesSeen:frames,send,plan,replacements:0})
    return await new Promise((resolve,reject)=>{
      socket.onopen=()=>socket.send(JSON.stringify(config))
      socket.onerror=()=>reject(Error('District socket failed'))
      socket.onmessage=({data})=>{
        const packet=JSON.parse(data)
        frames.push(packet)
        if(packet.campUpdate&&window.replacements<2){
          window.replacements++
          plan()
        }
        if(packet.invite)resolve(packet.invite)
      }
    })
  })
  const observed=[]
  watcher.on('websocket',s=>s.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.workers)observed.push(packet)
  }))
  await watcher.goto(origin+'/planet.html?seed=2&body=1&radius=384&seats=8#watch='+invite+'-7')
  await watcher.waitForSelector('#timber[data-phase=Idle]')
  await watcher.selectOption('#crew','0')
  await owner.evaluate(()=>send({worker:2,tree:11}))
  await owner.waitForFunction(()=>framesSeen.at(-1)?.worker?.tick>0)
  // Replace the search on each of the first two distinct camp ticks.
  await owner.evaluate(()=>plan())
  await owner.waitForFunction(()=>framesSeen.some(f=>f.rejected||f.workers?.[3].journey))
  const packets=await owner.evaluate(()=>framesSeen.slice())
  assert.ok(!packets.some(f=>f.rejected))
  assert.ok(packets.some(f=>f.planning))
  const interim=packets.filter(f=>f.campUpdate)
  assert.ok(interim.length>=2)
  assert.equal(await owner.evaluate(()=>window.replacements),2)
  const commit=packets.find(f=>f.workers?.[3].journey)
  assert.equal(commit.workers[3].tick,0)
  assert.deepEqual(commit.worker,interim.at(-1).worker)
  assert.ok(interim.every(f=>!f.workers[3].journey&&f.worker.tick>0))
  const ticks=packets.filter(f=>f.worker).map(f=>f.worker.tick)
  assert.ok(ticks.every((t,i)=>!i||t>=ticks[i-1]&&t<=ticks[i-1]+1))
  await watcher.waitForFunction(()=>+document.querySelector('#timber').dataset.tick>=2)
  assert.ok(observed.some(o=>o.campUpdate&&interim.some(f=>f.worker.tick===o.worker.tick)))
  assert.equal(await watcher.inputValue('#crew'),'0')
  assert.ok(await watcher.isEnabled('#crew'))
  await owner.evaluate(()=>send({worker:5,destination:'recall'}))
  await owner.waitForFunction(()=>framesSeen.at(-1).workers?.[3].phase==='Idle')
  await watcher.waitForFunction(()=>+document.querySelector('#timber').dataset.wood>=10,null,{timeout:45000})
  const final=observed.at(-1)
  assert.equal(final.workers[3].journey,null)
  assert.ok(final.workers.every(w=>w.wood===final.worker.wood))
  assert.equal(final.worker.wood+final.worker.load+final.worker.stock.reduce((a,b)=>a+b),6000)
  console.log({updates:interim.length,commitTick:commit.worker.tick,wood:final.worker.wood})
}finally{await browser.close()}
