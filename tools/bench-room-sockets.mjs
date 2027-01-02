// End-to-end load through the production Rust gateway. Every run owns its
// hosts, save directories and dynamically allocated ports.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {setTimeout as delay} from 'node:timers/promises'
import {gunzipSync} from 'node:zlib'
import {WebSocket} from 'ws'
import {createGame} from '../src/sim.js'
import {recordFrom} from '../src/replay.js'
import {saveMatch} from '../src/saves.js'
import {formation} from '../src/traffic.js'
import {updateVision} from '../src/visibility.js'
import {orderPacket} from '../web/protocol.js'

const binary=process.env.EARTH_TEST_WEB??'target/debug/earth-web'
const size=Number(process.argv[2]??16)
assert.ok(Number.isInteger(size)&&size>=1&&size<=32,'1–32 soldiers per seat')
const seeds=[42,43],seats=8
const stopped=new AbortController()
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>stopped.abort())
const stats=values=>{
  assert.ok(values.length)
  values.sort((a,b)=>a-b)
  const at=q=>Number(values[Math.ceil(q*values.length)-1].toFixed(3))
  return {n:values.length,median:at(.5),p95:at(.95),max:at(1)}
}

function fixture(dir,seed){
  const game=createGame(seats,{mapType:'generated',terrainKind:1,mapSize:7,seed})
  const armies=game.players.map((_,owner)=>{
    const home=game.entities.find(e=>e.owner===owner&&e.type==='town')
    const template=game.entities.find(e=>e.owner===owner&&e.type==='soldier')
    const x=365*Math.sign(home.x),z=365*Math.sign(home.z)
    const start=formation(size,x,z,game.movement,game.settings)
    const units=Array.from({length:size},(_,i)=>({...template,id:game.nextId++,...start(i)}))
    game.entities.push(...units)
    return {x,z,units,ids:units.map(u=>u.id)}
  })
  const fog=updateVision(game),room='load'+seed
  saveMatch(join(dir,room+'.json'),{version:1,seats:Array(seats).fill(null),game,fog,replay:recordFrom(game,fog)})
  return {room,game,armies}
}

async function until(check){
  const deadline=performance.now()+30000
  while(!check()){
    assert.ok(performance.now()<deadline,'Timed out waiting for '+check)
    await delay(10,undefined,{signal:stopped.signal})
  }
}

async function start(hosts){
  const dir=await mkdtemp(join(tmpdir(),'earth-sockets-'))
  const child=spawn(binary,[],{env:{...process.env,PORT:'0',SAVE_DIR:dir,EARTH_TICK_METRICS:'1'},stdio:['ignore','pipe','pipe']})
  const host={dir,child,ticks:[],frames:[]}
  hosts.push(host)
  host.done=new Promise(resolve=>{
    child.on('error',e=>{host.error=e})
    child.on('close',code=>{host.closed=true;resolve(code)})
  })
  for(const input of [child.stdout,child.stderr]){
    createInterface({input}).on('line',line=>{
      const port=line.match(/^Dawn to Orbit Rust listening on .*:(\d+)$/)
      if(port)host.port=Number(port[1])
      else if(line.startsWith('EARTH_TICK '))host.ticks.push(JSON.parse(line.slice(11)))
      else if(line.startsWith('EARTH_WS '))host.frames.push(JSON.parse(line.slice(9)))
      else console.error(line)
    })
  }
  await until(()=>{if(host.error)throw host.error;assert.ok(!host.closed);return host.port})
  if(process.platform==='linux'){
    const worker=(await readFile('/proc/'+child.pid+'/task/'+child.pid+'/children','utf8')).trim()
    assert.match(worker,/^\d+$/)
    host.scheduler=async()=> (await readFile('/proc/'+worker+'/schedstat','utf8')).trim().split(/\s+/).slice(0,2).map(n=>Number(n)/1e6)
  }
  return host
}

function client(port,{room,armies,game},results){
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws')
  const c={ws,seq:0,game}
  ws.on('error',error=>{c.error=error})
  ws.on('open',()=>ws.send(JSON.stringify({type:'join',room,count:seats,stateCodec:'gzip-1'})))
  ws.on('pong',data=>{if(results.active)results.pings.push(performance.now()-Number(data))})
  ws.on('message',(data,binary)=>{
    const now=performance.now()
    const body=binary?gunzipSync(data):data
    const packet=JSON.parse(body)
    if(packet.type==='error')c.error=Error(packet.message)
    if(packet.type==='welcome'){
      c.player=packet.player
      c.army=armies[c.player]
    }
    if(packet.type!=='state')return
    const {game}=packet
    c.tick=game.tick
    c.ready=packet.online.length===seats
    if(!results.active)return
    if(binary)results.compressed++
    results.bytes.push(data.length)
    results.json.push(body.length)
    if(c.last)results.intervals.push(now-c.last)
    c.last=now
    const unit=game.entities.find(e=>e.id===c.army.ids[0])
    if(c.sent&&unit.order?.x===c.expected.x&&unit.order.z===c.expected.z){
      results.ack.push(now-c.sent)
      c.sent=null
    }
    if(!c.moved&&c.begin&&(unit.x!==c.army.units[0].x||unit.z!==c.army.units[0].z)){
      c.moved=true
      results.moved.push(now-c.begin)
    }
  })
  return c
}

async function measure(independent){
  const hosts=[],clients=[]
  const results={compressed:0,ack:[],pings:[],bytes:[],json:[],intervals:[],moved:[]}
  try{
    await start(hosts)
    if(independent)await start(hosts)
    for(const [i,seed] of seeds.entries()){
      const host=hosts[i%hosts.length],match=fixture(host.dir,seed)
      for(let j=0;j<seats;j++)clients.push(client(host.port,match,results))
    }
    const all=check=>clients.every(c=>{
      if(c.error)throw c.error
      assert.ok(c.ws.readyState<=WebSocket.OPEN)
      return check(c)
    })
    await until(()=>all(c=>c.ready))
    for(const host of hosts){
      host.before=await host.scheduler?.()
      host.ticks.length=host.frames.length=0
    }
    stopped.signal.throwIfAborted()
    const begin=performance.now()
    results.active=true
    for(let wave=0;wave<3;wave++){
      for(const c of clients){
        const {x,z,ids}=c.army
        const cmd={type:'move',ids,x:-x+.375+wave*3,z:-z-.375+wave*2}
        c.expected=formation(size,cmd.x,cmd.z,c.game.movement,c.game.settings)(0)
        c.startTick=c.tick
        c.sent=performance.now()
        c.begin??=c.sent
        c.ws.send(JSON.stringify(orderPacket(c.player,c.tick,++c.seq,cmd)))
        c.ws.ping(String(performance.now()))
      }
      // Give every seat a chance to start before replacing a pending path.
      await until(()=>all(c=>!c.sent&&c.moved&&c.tick>=c.startTick+10))
    }
    const elapsed=performance.now()-begin
    results.active=false
    assert.ok(all(c=>c.moved))
    assert.equal(results.ack.length,clients.length*3)
    assert.equal(results.pings.length,results.ack.length)
    const workers=[]
    for(const host of hosts)if(host.scheduler){
      const [cpuMs,runQueueMs]=(await host.scheduler()).map((n,i)=>Math.round(n-host.before[i]))
      workers.push({cpuMs,runQueueMs})
    }
    const ticks=hosts.flatMap(h=>h.ticks),frames=hosts.flatMap(h=>h.frames)
    console.log(JSON.stringify({binary,size,routing:clients[0].game.marchRouting,hosts:hosts.length,clients:clients.length,elapsedMs:Math.round(elapsed),
      workers,simulationMs:stats(ticks.map(t=>t.simulationMs)),broadcastMs:stats(ticks.map(t=>t.broadcastMs)),
      checkUs:stats(frames.map(f=>f.checkUs)),encodeUs:stats(frames.map(f=>f.encodeUs)),sendUs:stats(frames.map(f=>f.sendUs)),
      pingMs:stats(results.pings),orderSeenMs:stats(results.ack),firstMoveMs:stats(results.moved),intervalMs:stats(results.intervals),
      gzipFrames:results.compressed,stateBytes:stats(results.bytes),jsonBytes:stats(results.json),totalStateBytes:results.bytes.reduce((a,b)=>a+b,0)}))
  }finally{
    for(const c of clients)c.ws.terminate()
    await Promise.all(hosts.map(async host=>{
      if(!host.closed)host.child.kill()
      const code=await host.done
      await rm(host.dir,{recursive:true,force:true})
      if(host.error)throw host.error
      assert.equal(code,0)
    }))
  }
}

await measure(false)
await measure(true)
