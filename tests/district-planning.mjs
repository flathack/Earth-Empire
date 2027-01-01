import {chromium} from 'playwright'
import assert from 'node:assert/strict'

// Use the browser's own WASM to project the native expedition benchmark.
const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage()
  await page.goto(origin+'/health')
  const result=await page.evaluate(async()=>{
    const {kernel:k,floatView}=await import('/kernel.js')
    const config={id:1,radius:384,seed:2,seat:7,live:true}
    const pose=floatView(k.globe_camps(1,384,2,8),8*175).slice(7*175,7*175+6)
    const goal=(angle,d)=>Array.from(floatView(k.globe_step(1,384,...pose,angle,d),3))
    const island=goal(24*Math.PI*2/36,948),coast=goal(0,275)
    const other=new WebSocket('/district')
    let otherTick=0
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Other room not running')),15000)
      other.onopen=()=>other.send(JSON.stringify(config))
      other.onmessage=({data})=>{
        const {worker}=JSON.parse(data)
        if(!worker)return
        if(worker.phase==='Idle'&&!worker.tick)other.send(JSON.stringify({id:1,seat:7,worker:2,tree:0}))
        if(worker.tick>0){otherTick=worker.tick;clearTimeout(timer);resolve()}
      }
    })
    const socket=new WebSocket('/district')
    const send=destination=>socket.send(JSON.stringify({id:1,seat:7,worker:2,destination}))
    const queue=[],waiters=[]
    socket.onmessage=({data})=>{
      const packet=JSON.parse(data)
      if(waiters.length)waiters.shift()(packet)
      else queue.push(packet)
    }
    function read(){
      if(queue.length)return Promise.resolve(queue.shift())
      return new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('Missing district reply')),15000)
        waiters.push(packet=>{clearTimeout(timeout);resolve(packet)})
      })
    }
    socket.onopen=()=>socket.send(JSON.stringify(config))
    try{
      const {invite}=await read()
      if(!invite)throw Error('Missing invitation')
      const first=await read()
      const start=performance.now()
      for(let i=0;i<8;i++){
        send({land:island})
        if(!(await read()).rejected)throw Error('Island accepted')
        if(JSON.stringify(first)!==JSON.stringify(await read()))throw Error('Rejected order moved worker')
      }
      const islandMs=performance.now()-start
      const before=otherTick
      send({land:coast})
      if(!(await read()).planning)throw Error('No planning boundary')
      socket.send(JSON.stringify({id:1,seat:7,worker:5,destination:{land:island}}))
      if(!(await read()).rejected)throw Error('Another citizen took over the route')
      // Supersede an active search, then replace the queued destination.
      for(let i=0;i<24;i++)send({land:i%2?coast:island})
      const {worker}=await read()
      if(!worker?.journey)throw Error('Superseded route committed')
      const concurrentTicks=otherTick-before
      const routeMs=performance.now()-start-islandMs
      send('recall')
      let home
      do{home=await read()}while(home.planning||home.worker?.phase==='Travelling'||home.worker?.phase==='Recalling')
      return {phase:worker.phase,steps:worker.tick,remaining:worker.journey.remaining,
        islandMs,routeMs,concurrentTicks,home:home.worker?.phase}
    }finally{socket.close();other.close()}
  })
  console.log(result)
  assert.equal(result.phase,'Travelling')
  assert.equal(result.steps,0)
  assert.ok(Math.abs(result.remaining-337.53379715256443)<1e-6)
  assert.ok(result.concurrentTicks>0)
  assert.equal(result.home,'Idle')
}finally{await browser.close()}
