import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
// Fixed stress fixture. Unit counts exceed the production population cap.
// Use only an isolated container and the private temporary save below.
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {writeFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {continentalArmy} from './helpers/continental-army.js'
import {fixture} from './helpers/army.js'
import {checkSave,saveMatch} from '../src/saves.js'
import {checksum,replay} from '../src/replay.js'
import {bindUser} from './docker-user.js'
import {connectTo,room} from './helpers/lobby.js'

const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:30000}).trim()
const render=process.env.ARMY_BROWSER==='1'
const resolution=process.env.ARMY_RESOLUTION??'1280x800'
assert.ok(['1280x800','1920x1080'].includes(resolution)&&(!process.env.ARMY_RESOLUTION||render))
const viewport=resolution==='1920x1080'?{width:1920,height:1080}:{width:1280,height:800}
const cities=process.env.ARMY_CONTINENTAL==='1'
const sustained=process.env.ARMY_SUSTAINED==='1'
assert.ok(!sustained||cities,'ARMY_SUSTAINED requires ARMY_CONTINENTAL=1')
const autosaves=process.env.ARMY_AUTOSAVES==='1'
assert.ok(!autosaves||sustained,'ARMY_AUTOSAVES requires ARMY_SUSTAINED=1')
const endTick=autosaves?200:100
const samples=Array.from({length:endTick/25},(_,i)=>(i+1)*25)
const suffix=(autosaves?'-saves':'')+(sustained?'-sustained':'')+(cities?'-continental':'')+(resolution==='1920x1080'?'-1080p':'')
const cap=Number(process.env.ARMY_FPS??0)
assert.ok(Number.isInteger(cap)&&cap>=0&&cap<=240&&(!cap||render))
const results=[]
mkdirSync('build',{recursive:true})
const report='build/load-'+(render?'chromium'+suffix+(cap?'-'+cap:''):'server'+suffix)+'.json'
rmSync(report,{force:true})
const image=docker('image','inspect','--format','{{.Id}}',process.env.EARTH_IMAGE||'dawn-to-orbit-earth:latest')
const user=bindUser(JSON.parse(docker('info','--format','{{json .SecurityOptions}}'))??[],process.getuid(),process.getgid())
const p95=values=>+values.toSorted((a,b)=>a-b)[Math.ceil(values.length*.95)-1].toFixed(2)
async function run(profile,ai,packed){
  const dir=mkdtempSync(join(tmpdir(),'earth-army-'))
  const file=join(dir,room+'.json')
  let id,browser,page,graphics=null,binaryFrames=0
  const received=Array.from({length:8},()=>[])
  function checkFrame(seat,tick,size,body,binary){
    // This fixture contains highly compressible JSON. Axum leaves smaller
    // states as text even for a client that negotiated gzip-1.
    const expected=packed&&body.length>=64*1024
    if(binary!==expected||binary&&size>=body.length)
      errors.push({seat,tick,size,decoded:body.length,binary,expected})
    received[seat].push(tick)
  }
  const errors=[]
  try{
    const {start,center}=cities?continentalArmy(profile,sustained):{start:fixture(profile)}
    const pressure=[]
    const health=new Map(start.game.entities.filter(e=>e.type==='soldier').map(e=>[e.id,e.hp]))
    function sampleFire(msg){
      if(!sustained||msg.game.tick%25)return
      const soldiers=msg.game.entities.filter(e=>e.type==='soldier')
      const damaged=soldiers.filter(e=>e.hp<health.get(e.id)).length
      for(const e of soldiers)health.set(e.id,e.hp)
      pressure.push({tick:msg.game.tick,visible:soldiers.length,damaged})
    }
    const {mapType,seed,startEpoch,stock}=start.game.settings
    saveMatch(file,start)
    id=docker('run','--detach','--pull=never','--publish','127.0.0.1::8080','--user',user,
      '--env','EARTH_TICK_METRICS=1','--mount','type=bind,src='+dir+',dst=/data',image)
    const address=docker('port',id,'8080/tcp')
    assert.match(address,/^127\.0\.0\.1:\d+$/)
    for(let i=0;;i++){
      if((await fetch('http://'+address+'/health',{signal:AbortSignal.timeout(1000)}).catch(()=>null))?.ok)break
      if(i>=80)throw Error('Host unavailable')
      await delay(100)
    }
    const clients=[],gaps=[],memory=[]
    const streams=[]
    let frames=0,bytes=0,decoded=0,compressed=0
    for(let i=0;i<(ai||render?7:8);i++){
      let last
      const stream=createHash('sha256')
      streams.push(stream)
      const client=await connectTo(Number(address.split(':')[1]),30000,(msg,size,body,binary)=>{
        if(msg.type!=='state'||msg.lobby||msg.game.tick<1||msg.game.tick>endTick)return
        if(i===0)sampleFire(msg)
        checkFrame(i,msg.game.tick,size,body,binary)
        const now=performance.now()
        if(last!==undefined)gaps.push(now-last)
        last=now
        stream.update(body)
        decoded+=body.length
        if(binary)compressed++
        frames++
        bytes+=size
      })
      assert.equal((await client.join({lobby:true,count:8,stateCodec:packed?'gzip-1':undefined})).player,i)
      clients.push(client)
    }
    if(render){
      const {chromium}=await import('playwright')
      browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
        args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
      page=await browser.newPage({viewport,deviceScaleFactor:1})
      page.on('pageerror',err=>errors.push(err.message))
      page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
      const browserStream=cities?createHash('sha256'):null
      if(browserStream)streams.push(browserStream)
      page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
        const binary=typeof payload!=='string'
        const body=binary?gunzipSync(payload):Buffer.from(payload)
        const msg=JSON.parse(body)
        if(msg.type!=='state'||msg.lobby||msg.game.tick<1||msg.game.tick>endTick)return
        browserStream?.update(body)
        checkFrame(7,msg.game.tick,binary?payload.length:body.length,body,binary)
        if(binary)binaryFrames++
      }))
      // Let Chromium finish processing the new Docker network interface before loading modules.
      await delay(2000)
      await page.goto('http://'+address+'/?room='+room+'&count=8&lobby=1&frameProbe=1'+(cap?'&fps='+cap:''))
      await page.click('#ready')
      await page.waitForSelector('#ready[aria-pressed=true]')
    }
    if(ai){
      clients[0].send({type:'slot',seat:7,role:'computer'})
      await clients[0].state(s=>s.lobby.roles[7]==='computer')
    }
    for(const c of clients)c.send({type:'ready',ready:true})
    await clients[0].state(s=>s.lobby.ready.slice(0,clients.length).every(Boolean))
    const sample=()=>memory.push(Number(docker('exec',id,'cat','/sys/fs/cgroup/memory.current')))
    sample()
    clients[0].send({type:'start'})
    if(render){
      await page.waitForSelector('#waiting',{state:'hidden'})
      const map=page.locator('#map')
      if(center){
        const position=await map.evaluate((m,{x,z})=>({
          x:m.clientWidth*(.5+x/2048),y:m.clientHeight*(.5+z/2048)
        }),center)
        await map.click({position})
        await page.mouse.move(viewport.width/2,viewport.height/2)
        await page.mouse.wheel(0,600)
      }else await map.click({position:{x:86,y:62}})
      await page.evaluate(()=>{
        window.times=[]
        document.querySelector('#world').addEventListener('earth-render',()=>window.times.push(performance.now()))
      })
    }
    let combat
    for(const tick of samples){
      await Promise.all(clients.map(c=>c.state(s=>s.game.tick>=tick)))
      sample()
      if(render&&center&&tick===25){
        const times=await page.evaluate(()=>window.times)
        assert.ok(times.length>1,'camera did not reach battlefield in time')
        combat={tick:received[7].at(-1),frames:times.length,
          fps:+(1000*(times.length-1)/(times.at(-1)-times[0])).toFixed(1)}
        await page.screenshot({path:'build/battle-'+profile+suffix+'.jpg'})
      }
    }
    if(render){
      const {times,gpu,width,height}=await page.evaluate(()=>{
        const canvas=document.querySelector('#world'),gl=canvas.getContext('webgl2')
        const ext=gl.getExtension('WEBGL_debug_renderer_info')
        return {times:window.times,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown',
          width:canvas.width,height:canvas.height}
      })
      assert.deepEqual({width,height},viewport,'Unexpected canvas resolution')
      for(let i=0;i<100&&received[7].length<endTick;i++)await delay(20)
      assert.ok(times.length>1&&binaryFrames>0)
      assert.deepEqual(errors,[])
      assert.match(await page.textContent('#status'),/online/)
      const intervals=times.slice(1).map((t,i)=>t-times[i])
      const fps=1000*intervals.length/(times.at(-1)-times[0])
      if(cap)assert.ok(fps<=cap*1.1,'renderer bypassed cap: '+fps)
      graphics={combat,chromium:browser.version(),gpu,width,height,cap,intervals,binaryFrames,textFrames:received[7].length-binaryFrames}
      console.log({profile,combat,chromium:browser.version(),binaryFrames,cap,fps:+fps.toFixed(1),frameP95:p95(intervals)})
      await page.screenshot({path:'build/army-'+profile+suffix+(cap?'-'+cap:'')+'.jpg'})
    }
    docker('stop',id)
    const output=spawnSync('docker',['logs',id],{encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024})
    assert.equal(output.status,0)
    const logs=output.stdout+'\n'+output.stderr
    const saved=JSON.parse(readFileSync(file,'utf8'))
    checkSave(saved)
    const hash=checksum(replay(saved.replay,saved.game.tick))
    assert.equal(hash,checksum(saved.game))
    if(autosaves)for(const slot of [1,2]){
      const auto=JSON.parse(readFileSync(file+'.auto-'+slot,'utf8'))
      checkSave(auto)
      assert.equal(auto.game.tick,slot*100)
      assert.equal(checksum(auto.game),saved.replay.checks.find(c=>c.tick===auto.game.tick)?.hash)
      assert.deepEqual(auto.replay.checks,saved.replay.checks.slice(0,slot))
    }
    const aiOrders=saved.replay.orders.filter(o=>o.player===7).length
    if(ai)assert.ok(aiOrders>0)
    const troops=saved.game.entities.filter(e=>e.type==='soldier')
    assert.ok(troops.length<2048||troops.some(e=>e.hp<e.maxHp))
    if(sustained){
      assert.deepEqual(pressure,samples.map(tick=>({tick,visible:2048,damaged:2048})))
      console.log({profile,pressure})
    }
    const ticks=logs.split('\n').filter(l=>l.startsWith('EARTH_TICK ')).map(l=>JSON.parse(l.slice(11))).slice(0,endTick)
    assert.deepEqual(ticks.map(t=>t.tick),Array.from({length:endTick},(_,i)=>i+1))
    if(autosaves){
      assert.deepEqual(ticks.filter(t=>t.encodeMs>0&&t.commitMs>0).map(t=>t.tick),[100,200])
      console.log(JSON.stringify({profile,saves:ticks.filter(t=>t.tick%100===0||t.totalMs>100)}))
    }
    const sockets=logs.split('\n').filter(l=>l.startsWith('EARTH_WS ')).map(l=>JSON.parse(l.slice(9)))
      .filter(s=>s.tick>=1&&s.tick<=endTick).sort((a,b)=>a.tick-b.tick)
    const peers=clients.length+Number(render)
    assert.deepEqual(sockets.map(s=>s.tick),Array.from({length:endTick*peers},(_,i)=>1+Math.floor(i/peers)))
    const phases={viewMs:ticks.map(t=>t.viewMs),jsonMs:ticks.map(t=>t.jsonMs),handoffMs:ticks.map(t=>t.handoffMs),
      checkUs:sockets.map(s=>s.checkUs),encodeUs:sockets.map(s=>s.encodeUs),sendUs:sockets.map(s=>s.sendUs)}
    for(const samples of Object.values(phases))assert.ok(samples.every(v=>Number.isFinite(v)&&v>=0))
    const digest=createHash('sha256')
    for(const stream of streams)digest.update(stream.digest())
    const wireHash=digest.digest('hex')
    assert.deepEqual(errors,[])
    for(const ticks of received.slice(0,peers))assert.deepEqual(ticks,Array.from({length:endTick},(_,i)=>i+1))
    assert.equal(compressed>0,packed)
    console.log(JSON.stringify({profile,phaseP95:Object.fromEntries(Object.entries(phases).map(([k,v])=>[k,p95(v)])),compressed,decoded,wireHash,clients:clients.length,aiOrders,frames,bytes,memory,gapP95:p95(gaps),
      simP95:p95(ticks.map(t=>t.simulationMs)),broadcastP95:p95(ticks.map(t=>t.broadcastMs)),
      totalP95:p95(ticks.map(t=>t.totalMs)),over100:ticks.filter(t=>t.totalMs>100).length,
      maxMs:+Math.max(...ticks.map(t=>t.totalMs)).toFixed(2),survivors:troops.length,tick:saved.game.tick,hash}))
    assert.equal(frames,clients.length*endTick)
    if(packed)results.push({profile,image,mapType,seed,startEpoch,stock,ai,aiOrders,clients:clients.length,
      ...(cities?{center,wireHash,mapSize:start.game.settings.mapSize,entities:start.game.entities.length}:{}),
      ...(sustained?{pressure,hash}:{}),
      ...(autosaves?{timings:ticks}:{}),
      soldiers:start.game.entities.filter(e=>e.type==='soldier').length,frames,bytes,decoded,memory,
      gaps,tickMs:ticks.map(t=>t.totalMs),simMs:ticks.map(t=>t.simulationMs),phases,graphics})
    return {decoded,wireHash}
  }finally{
    await browser?.close()
    try{if(id)docker('rm','-f',id)}finally{rmSync(dir,{recursive:true,force:true})}
  }
}
for(const profile of ['EE','AoC'])for(const ai of (render||cities?[false]:[false,true])){
  const result=await run(profile,ai,true)
  if(!render&&process.env.COMPARE==='1')assert.deepEqual(await run(profile,ai,false),result)
}
writeFileSync(report,JSON.stringify(results)+'\n')
