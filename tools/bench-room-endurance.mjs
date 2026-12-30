// Long-running multi-room endurance benchmark for #329.
// Compares shared (1 host) vs separated (1 host per room) execution with the
// Release Rust gateway, active periodic checkpoints/autosaves, mid-match
// reconnects, diverging targets, realistic TCP latency/jitter, CPU affinity
// and optional background CPU contention.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {access,mkdtemp,readFile,rm,stat,writeFile} from 'node:fs/promises'
import {availableParallelism,cpus,tmpdir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {setTimeout as delay} from 'node:timers/promises'
import {gunzipSync} from 'node:zlib'
import {WebSocket} from 'ws'
import {createGame} from '../src/sim.js'
import {recordFrom} from '../src/replay.js'
import {checkSave,interval as saveInterval,saveMatch} from '../src/saves.js'
import {formation} from '../src/traffic.js'
import {updateVision} from '../src/visibility.js'
import {orderPacket} from '../web/protocol.js'
import {landPoint} from '../web/terrain-rules.js'
import {
  createLatencyProxy,
  divergingTargets,
  readProcessMetrics,
  splitTicks,
  stats,
} from './room-endurance-lib.mjs'

const binary=process.env.EARTH_TEST_WEB??'target/release/earth-web'
const args=process.argv.slice(2)
const flag=(name,fallback)=>{
  const i=args.indexOf('--'+name)
  return i>=0&&i+1<args.length?args[i+1]:fallback
}
const size=Number(flag('soldiers','16'))
const waves=Number(flag('waves','10'))
const waveTicks=Number(flag('wave-ticks','22'))
const oneWayMs=Number(flag('delay-ms','18'))
const jitterMs=Number(flag('jitter-ms','14'))
const onlyScenario=flag('scenario',null)
const outPath=flag('out',null)

assert.ok(Number.isInteger(size)&&size>=1&&size<=32,'1–32 soldiers per seat')
assert.ok(Number.isInteger(waves)&&waves>=2&&waves<=40,'2–40 waves')
assert.ok(Number.isInteger(waveTicks)&&waveTicks>=10&&waveTicks<=100,'10–100 ticks per wave')

const seats=8
const coreCount=availableParallelism()
const stopped=new AbortController()
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>stopped.abort())

function maskFor(list){
  return list.map(i=>i%coreCount).filter((v,i,a)=>a.indexOf(v)===i).join(',')
}

const scenarios=[
  {
    name:'2r-distributed',
    rooms:2,
    seeds:[42,43],
    sharedCpus:maskFor([0,1]),
    separatedCpus:[maskFor([0,1]),maskFor([2,3])],
    burners:0,
    burnerCpus:null,
  },
  {
    name:'2r-contended',
    rooms:2,
    seeds:[42,43],
    sharedCpus:maskFor([0,1]),
    separatedCpus:[maskFor([0,1]),maskFor([0,1])],
    burners:2,
    burnerCpus:maskFor([0,1]),
  },
  {
    name:'4r-distributed',
    rooms:4,
    seeds:[42,43,44,45],
    sharedCpus:maskFor([0,1]),
    separatedCpus:[maskFor([0,1]),maskFor([2,3]),maskFor([4,5]),maskFor([6,7])],
    burners:0,
    burnerCpus:null,
  },
  {
    name:'4r-contended',
    rooms:4,
    seeds:[42,43,44,45],
    sharedCpus:maskFor([0,1,2,3]),
    separatedCpus:[maskFor([0]),maskFor([1]),maskFor([2]),maskFor([3])],
    burners:2,
    burnerCpus:maskFor([0,1]),
  },
]

function spawnPinned(cmd,cmdArgs,options,cpuMask){
  if(process.platform==='linux'&&cpuMask){
    return spawn('taskset',['-c',cpuMask,cmd,...cmdArgs],options)
  }
  return spawn(cmd,cmdArgs,options)
}

function fixture(dir,seed){
  const game=createGame(seats,{mapType:'generated',terrainKind:1,mapSize:7,seed})
  const armies=game.players.map((_,owner)=>{
    const home=game.entities.find(e=>e.owner===owner&&e.type==='town')
    const template=game.entities.find(e=>e.owner===owner&&e.type==='soldier')
    // Place each army on verified walkable land near its own home sector.
    let origin=null
    for(let attempt=0;attempt<32;attempt++){
      const angle=(owner*.9+attempt*.55)%(2*Math.PI)
      const r=14+(attempt%4)*6
      const x=Math.round((home.x+Math.cos(angle)*r)*8)/8
      const z=Math.round((home.z+Math.sin(angle)*r)*8)/8
      if(!landPoint(game.settings,x,z,6))continue
      const slot=formation(size,x,z,game.movement,game.settings)
      let ok=true
      for(let i=0;i<size;i++){
        const p=slot(i)
        if(!landPoint(game.settings,p.x,p.z,.5)){ok=false;break}
      }
      if(ok){origin={x,z,slot};break}
    }
    assert.ok(origin,'no walkable army spawn for seat '+owner)
    const units=Array.from({length:size},(_,i)=>({...template,id:game.nextId++,...origin.slot(i)}))
    game.entities.push(...units)
    return {x:origin.x,z:origin.z,units,ids:units.map(u=>u.id)}
  })
  const targets=divergingTargets(game,armies,waves)
  const fog=updateVision(game),room='load'+seed
  saveMatch(join(dir,room+'.json'),{version:1,seats:Array(seats).fill(null),game,fog,replay:recordFrom(game,fog)})
  return {room,seed,game,armies,targets}
}

async function until(check,label='condition',timeoutMs=60000){
  const deadline=performance.now()+timeoutMs
  while(!check()){
    assert.ok(performance.now()<deadline,'Timed out waiting for '+label)
    await delay(10,undefined,{signal:stopped.signal})
  }
}

async function startHost(hosts,cpuMask,proxySeed){
  const dir=await mkdtemp(join(tmpdir(),'earth-endurance-'))
  const child=spawnPinned(binary,[],{
    env:{...process.env,PORT:'0',SAVE_DIR:dir,EARTH_TICK_METRICS:'1'},
    stdio:['ignore','pipe','pipe'],
  },cpuMask)
  const host={dir,child,cpuMask,ticks:[],frames:[],rooms:[]}
  hosts.push(host)
  host.done=new Promise(resolve=>{
    child.on('error',e=>{host.error=e})
    child.on('close',code=>{host.closed=true;resolve(code)})
  })
  for(const input of [child.stdout,child.stderr]){
    createInterface({input}).on('line',line=>{
      const port=line.match(/^Earth Empire Rust listening on .*:(\d+)$/)
      if(port)host.port=Number(port[1])
      else if(line.startsWith('EARTH_TICK '))host.ticks.push(JSON.parse(line.slice(11)))
      else if(line.startsWith('EARTH_WS '))host.frames.push(JSON.parse(line.slice(9)))
      else console.error(line)
    })
  }
  await until(()=>{
    if(host.error)throw host.error
    assert.ok(!host.closed,'host exited prematurely')
    return host.port
  },'host port')
  host.proxy=await createLatencyProxy(host.port,{baseMs:oneWayMs,jitterMs,seed:proxySeed})
  if(process.platform==='linux'){
    const workerRaw=(await readFile(`/proc/${child.pid}/task/${child.pid}/children`,'utf8')).trim()
    assert.match(workerRaw,/^\d+$/,'expected single node worker child')
    host.workerPid=Number(workerRaw)
  }
  return host
}

function startBurners(count,cpuMask){
  const list=[]
  for(let i=0;i<count;i++){
    const child=spawnPinned(process.execPath,['-e',
      'let x=1;while(true){x=(Math.imul(x,1664525)+1013904223)>>>0;}'],
      {stdio:'ignore'},cpuMask)
    list.push(child)
  }
  return list
}

function connectClient(proxyPort,match,results,existing=null){
  const ws=new WebSocket('ws://127.0.0.1:'+proxyPort+'/ws')
  const c=existing??{
    proxyPort,match,seq:0,game:match.game,
    rejoinPending:false,rejoinStart:0,rejoins:0,
  }
  c.ws=ws
  c.ready=false
  c.disconnected=false
  ws.on('error',error=>{
    if(!c.intentionalClose)c.error=error
  })
  ws.on('open',()=>{
    const joinMsg={type:'join',room:match.room,count:seats,stateCodec:'gzip-1'}
    if(c.token)joinMsg.token=c.token
    ws.send(JSON.stringify(joinMsg))
  })
  ws.on('pong',data=>{
    if(results.active&&!c.disconnected)results.pings.push(performance.now()-Number(data))
  })
  ws.on('message',(data,binary)=>{
    const now=performance.now()
    const body=binary?gunzipSync(data):data
    const packet=JSON.parse(body)
    if(packet.type==='error')c.error=Error(packet.message)
    if(packet.type==='welcome'){
      if(c.player!==undefined)assert.equal(packet.player,c.player,'seat mismatch on rejoin')
      c.player=packet.player
      c.token=packet.token
      c.seq=Math.max(c.seq,packet.lastSeq??0)
      c.army=match.armies[c.player]
    }
    if(packet.type!=='state')return
    const {game}=packet
    c.tick=game.tick
    c.ready=packet.online.length===seats
    if(c.rejoinPending){
      c.rejoinPending=false
      c.rejoins++
      results.rejoins.push(now-c.rejoinStart)
    }
    if(!results.active)return
    if(binary)results.compressed++
    results.bytes.push(data.length)
    results.json.push(body.length)
    if(c.last&&!c.skipInterval)results.intervals.push(now-c.last)
    c.skipInterval=false
    c.last=now
    const unit=game.entities.find(e=>e.id===c.army.ids[0])
    if(c.sent&&unit?.order?.x===c.expected.x&&unit.order.z===c.expected.z){
      results.ack.push(now-c.sent)
      results.lastOrderAckAt=now
      c.sent=null
    }
    if(!c.moved&&c.begin&&unit&&(unit.x!==c.army.units[0].x||unit.z!==c.army.units[0].z)){
      c.moved=true
      results.moved.push(now-c.begin)
    }
  })
  return c
}

async function reconnectSubset(clients,results,wave){
  // Reconnect two seats per room during selected waves to exercise token
  // authentication and live state resync under load.
  const byRoom=new Map()
  for(const c of clients){
    const key=c.match.room
    if(!byRoom.has(key))byRoom.set(key,[])
    byRoom.get(key).push(c)
  }
  const chosen=[]
  for(const group of byRoom.values()){
    group.sort((a,b)=>a.player-b.player)
    const offset=(wave%4)*2
    chosen.push(group[offset%group.length],group[(offset+1)%group.length])
  }
  for(const c of chosen){
    c.intentionalClose=true
    c.disconnected=true
    c.rejoinPending=true
    c.rejoinStart=performance.now()
    c.skipInterval=true
    c.ws.terminate()
  }
  await delay(60)
  for(const c of chosen){
    c.intentionalClose=false
    connectClient(c.proxyPort,c.match,results,c)
  }
  await until(()=>chosen.every(c=>{
    if(c.error)throw c.error
    return !c.rejoinPending&&c.ws.readyState===WebSocket.OPEN
  }),'client rejoin wave '+wave)
}

async function measure(scenario,independent){
  const hosts=[],clients=[],burners=[]
  const results={compressed:0,ack:[],pings:[],bytes:[],json:[],intervals:[],moved:[],rejoins:[]}
  try{
    const hostCount=independent?scenario.rooms:1
    for(let h=0;h<hostCount;h++){
      const mask=independent?scenario.separatedCpus[h]:scenario.sharedCpus
      await startHost(hosts,mask,100+h*37+(independent?500:0))
    }
    for(const [i,seed] of scenario.seeds.entries()){
      const host=hosts[i%hosts.length]
      const match=fixture(host.dir,seed)
      host.rooms.push(match.room)
      for(let j=0;j<seats;j++)clients.push(connectClient(host.proxy.port,match,results))
    }
    const all=check=>clients.every(c=>{
      if(c.error)throw c.error
      assert.ok(c.ws.readyState<=WebSocket.OPEN,'unexpected closed client socket')
      return check(c)
    })
    await until(()=>all(c=>c.ready),'initial lobby ready')

    if(scenario.burners>0){
      burners.push(...startBurners(scenario.burners,scenario.burnerCpus))
      await delay(100)
    }

    for(const host of hosts){
      host.gwBefore=await readProcessMetrics(host.child.pid)
      host.workerBefore=host.workerPid?await readProcessMetrics(host.workerPid):null
      host.ticks.length=host.frames.length=0
    }

    stopped.signal.throwIfAborted()
    const begin=performance.now()
    results.active=true
    let lastOrderSentMs=0
    const reconnectWaves=waves>=8?[3,7]:[Math.floor(waves/2)]

    for(let wave=0;wave<waves;wave++){
      if(reconnectWaves.includes(wave)){
        await reconnectSubset(clients,results,wave)
      }
      for(const c of clients){
        const target=c.match.targets[c.player][wave]
        const cmd={type:'move',ids:c.army.ids,x:target.x,z:target.z}
        c.expected=formation(size,cmd.x,cmd.z,c.game.movement,c.game.settings)(0)
        c.startTick=c.tick
        c.sent=performance.now()
        c.begin??=c.sent
        lastOrderSentMs=c.sent-begin
        c.ws.send(JSON.stringify(orderPacket(c.player,c.tick,++c.seq,cmd)))
        c.ws.ping(String(performance.now()))
      }
      await until(()=>all(c=>!c.sent&&c.moved&&c.tick>=c.startTick+waveTicks),'wave '+wave)
    }

    const elapsedMs=performance.now()-begin
    const lastOrderAckMs=results.lastOrderAckAt?results.lastOrderAckAt-begin:elapsedMs
    results.active=false
    assert.ok(all(c=>c.moved),'all seats moved')
    assert.equal(results.ack.length,clients.length*waves,'all orders acknowledged')
    assert.equal(results.pings.length,results.ack.length,'all pings answered')

    const workerMetrics=[],gatewayMetrics=[]
    for(const host of hosts){
      const gwAfter=await readProcessMetrics(host.child.pid)
      gatewayMetrics.push({
        cpuMs:Math.round(gwAfter.cpuMs-host.gwBefore.cpuMs),
        runQueueMs:Math.round(gwAfter.runQueueMs-host.gwBefore.runQueueMs),
        rssMiB:gwAfter.rssMiB,
        hwmMiB:gwAfter.hwmMiB,
      })
      if(host.workerPid){
        const wkAfter=await readProcessMetrics(host.workerPid)
        workerMetrics.push({
          cpuMs:Math.round(wkAfter.cpuMs-host.workerBefore.cpuMs),
          runQueueMs:Math.round(wkAfter.runQueueMs-host.workerBefore.runQueueMs),
          mainCpuMs:Math.round(wkAfter.mainCpuMs-host.workerBefore.mainCpuMs),
          mainRunQueueMs:Math.round(wkAfter.mainRunQueueMs-host.workerBefore.mainRunQueueMs),
          rssMiB:wkAfter.rssMiB,
          hwmMiB:wkAfter.hwmMiB,
        })
      }
    }

    for(const b of burners)b.kill()
    burners.length=0
    for(const c of clients){
      c.intentionalClose=true
      c.ws.terminate()
    }
    for(const host of hosts){
      await host.proxy.close()
      if(!host.closed)host.child.kill()
      const code=await host.done
      if(host.error)throw host.error
      assert.equal(code,0,'host exited with non-zero code '+code)
    }

    // Verify saved files, checkpoint hashes and rotating periodic autosaves.
    const saves=[]
    for(const host of hosts){
      for(const room of host.rooms){
        const primaryPath=join(host.dir,room+'.json')
        const raw=await readFile(primaryPath,'utf8')
        const data=JSON.parse(raw)
        checkSave(data)
        const autoSlots=[]
        for(const slot of [1,2,3]){
          const p=join(host.dir,`${room}.json.auto-${slot}`)
          try{
            const info=await stat(p)
            autoSlots.push({slot,bytes:info.size})
          }catch{}
        }
        saves.push({
          room,
          finalTick:data.game.tick,
          bytes:Buffer.byteLength(raw,'utf8'),
          checkpoints:data.replay.checks.map(ch=>ch.tick),
          autosaves:autoSlots.length,
        })
      }
    }

    const ticks=hosts.flatMap(h=>h.ticks)
    const frames=hosts.flatMap(h=>h.frames)
    const split=splitTicks(ticks,saveInterval)
    const totalWorkerHwmMiB=Number(workerMetrics.reduce((s,m)=>s+m.hwmMiB,0).toFixed(2))
    const totalGatewayHwmMiB=Number(gatewayMetrics.reduce((s,m)=>s+m.hwmMiB,0).toFixed(2))
    const totalHwmMiB=Number((totalWorkerHwmMiB+totalGatewayHwmMiB).toFixed(2))

    return {
      scenario:scenario.name,
      mode:independent?'separated':'shared',
      binary,
      cpuModel:cpus()[0]?.model??'unknown',
      nodeVersion:process.version,
      rooms:scenario.rooms,
      hosts:hosts.length,
      clients:clients.length,
      soldiersPerSeat:size,
      waves,
      waveTicks,
      networkDelay:{oneWayMs,jitterMs},
      cpuMasks:independent?scenario.separatedCpus:[scenario.sharedCpus],
      backgroundBurners:scenario.burners,
      burnerCpus:scenario.burnerCpus,
      elapsedMs:Math.round(elapsedMs),
      lastOrderSentMs:Math.round(lastOrderSentMs),
      lastOrderAckMs:Math.round(lastOrderAckMs),
      ticksTotal:ticks.length,
      ticksOver100ms:split.over100ms,
      regularTicksOver100ms:split.regularOver100ms,
      checkpointTicksOver100ms:split.checkpointOver100ms,
      simulationMs:stats(ticks.map(t=>t.simulationMs)),
      broadcastMs:stats(ticks.map(t=>t.broadcastMs)),
      totalTickMs:stats(ticks.map(t=>t.totalMs)),
      regularTickMs:split.regular.length?stats(split.regular.map(t=>t.totalMs)):null,
      checkpointTickMs:split.checkpoint.length?stats(split.checkpoint.map(t=>t.totalMs)):null,
      checkUs:stats(frames.map(f=>f.checkUs)),
      encodeUs:stats(frames.map(f=>f.encodeUs)),
      sendUs:stats(frames.map(f=>f.sendUs)),
      pingMs:stats(results.pings),
      orderSeenMs:stats(results.ack),
      firstMoveMs:stats(results.moved),
      intervalMs:stats(results.intervals),
      rejoinCount:results.rejoins.length,
      rejoinMs:results.rejoins.length?stats(results.rejoins):null,
      gzipFrames:results.compressed,
      stateBytes:stats(results.bytes),
      jsonBytes:stats(results.json),
      totalStateBytes:results.bytes.reduce((a,b)=>a+b,0),
      workers:workerMetrics,
      gateways:gatewayMetrics,
      memory:{
        workerHwmMiB:totalWorkerHwmMiB,
        gatewayHwmMiB:totalGatewayHwmMiB,
        totalHwmMiB,
        hwmPerRoomMiB:Number((totalHwmMiB/scenario.rooms).toFixed(2)),
      },
      saves,
    }
  }finally{
    for(const b of burners)b.kill()
    for(const c of clients)c.ws?.terminate()
    await Promise.all(hosts.map(async host=>{
      await host.proxy?.close().catch(()=>{})
      if(!host.closed)host.child.kill()
      await host.done.catch(()=>{})
      await rm(host.dir,{recursive:true,force:true})
    }))
  }
}

await access(binary)
const selected=onlyScenario?scenarios.filter(s=>s.name===onlyScenario):scenarios
assert.ok(selected.length,'unknown scenario: '+onlyScenario)
const rows=[]
for(const scenario of selected){
  for(const independent of [false,true]){
    const record=await measure(scenario,independent)
    rows.push(record)
    console.log(JSON.stringify(record))
  }
}
if(outPath){
  await writeFile(outPath,rows.map(r=>JSON.stringify(r)).join('\n')+'\n','utf8')
}
