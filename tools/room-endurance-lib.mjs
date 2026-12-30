// Shared deterministic helpers for multi-room endurance benchmarks (#329).
import assert from 'node:assert/strict'
import {createServer,connect} from 'node:net'
import {readdir,readFile} from 'node:fs/promises'
import {checkSave,slots,interval} from '../src/saves.js'
import {checksum} from '../src/replay.js'
import {kernel} from '../web/kernel.js'
import {formation} from '../src/traffic.js'
import {landPoint} from '../web/terrain-rules.js'

export function stats(values){
  assert.ok(values.length,'empty metric series')
  const sorted=[...values].sort((a,b)=>a-b)
  const at=q=>Number(sorted[Math.max(0,Math.ceil(q*sorted.length)-1)].toFixed(3))
  return {n:sorted.length,median:at(.5),p95:at(.95),max:at(1)}
}

export function seeded(seed){
  let state=(seed>>>0)||1
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0
    return state/4294967296
  }
}

// Pick distinct walkable land destinations around the inland sea perimeter so
// each seat and wave computes its own long-range route instead of mirroring.
export function divergingTargets(game,armies,waves){
  const seats=armies.length
  const anchors=game.players.map((_,owner)=>{
    const home=game.entities.find(e=>e.owner===owner&&e.type==='town')
    assert.ok(home,'missing town for seat '+owner)
    return {x:home.x,z:home.z}
  })
  const plan=Array.from({length:seats},()=>[])
  for(let wave=0;wave<waves;wave++){
    const used=new Set()
    for(let seat=0;seat<seats;seat++){
      const targetSeat=(seat+2+wave*3+(seat%3))%seats
      const anchor=anchors[targetSeat===seat?(targetSeat+1)%seats:targetSeat]
      let chosen=null
      for(let attempt=0;attempt<48;attempt++){
        const angle=(seat*1.17+wave*2.03+attempt*.57)%(2*Math.PI)
        const radius=14+(attempt%6)*12
        const x=Math.round((anchor.x+Math.cos(angle)*radius)*8)/8
        const z=Math.round((anchor.z+Math.sin(angle)*radius)*8)/8
        const key=Math.round(x/4)+','+Math.round(z/4)
        if(used.has(key))continue
        const previous=wave?plan[seat][wave-1]:armies[seat]
        if(Math.hypot(x-previous.x,z-previous.z)<140)continue
        if(!landPoint(game.settings,x,z,6))continue
        const slot=formation(armies[seat].ids.length,x,z,game.movement,game.settings)
        let ok=true
        for(let i=0;i<armies[seat].ids.length;i++){
          const p=slot(i)
          if(!landPoint(game.settings,p.x,p.z,.5)){ok=false;break}
        }
        if(!ok)continue
        used.add(key)
        chosen={x,z}
        break
      }
      assert.ok(chosen,`no walkable diverging target for seat ${seat} wave ${wave}`)
      plan[seat].push(chosen)
    }
  }
  return plan
}

// Lightweight bidirectional TCP relay that injects deterministic latency and
// jitter without requiring root privileges or kernel netem rules.
export async function createLatencyProxy(targetPort,{baseMs=18,jitterMs=14,seed=1}={}){
  const next=seeded(seed)
  const sockets=new Set()
  const timers=new Set()
  function pipeDelayed(from,to,offsetMs){
    let tail=0
    from.on('data',chunk=>{
      const now=performance.now()
      const delayMs=Math.max(0,offsetMs+next()*jitterMs)
      const fireAt=Math.max(tail,now+delayMs)
      tail=fireAt
      const wait=Math.max(0,fireAt-now)
      const timer=setTimeout(()=>{
        timers.delete(timer)
        if(!to.destroyed&&to.writable)to.write(chunk)
      },wait)
      timers.add(timer)
    })
    from.on('end',()=>{
      const wait=Math.max(0,tail-performance.now())
      const timer=setTimeout(()=>{
        timers.delete(timer)
        if(!to.destroyed)to.end()
      },wait)
      timers.add(timer)
    })
    from.on('error',()=>to.destroy())
  }
  const server=createServer(client=>{
    const upstream=connect(targetPort,'127.0.0.1')
    sockets.add(client)
    sockets.add(upstream)
    client.setNoDelay(true)
    upstream.setNoDelay(true)
    const oneWay=baseMs
    pipeDelayed(client,upstream,oneWay)
    pipeDelayed(upstream,client,oneWay)
    const cleanup=()=>{
      sockets.delete(client)
      sockets.delete(upstream)
    }
    client.on('close',cleanup)
    upstream.on('close',cleanup)
  })
  await new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(0,'127.0.0.1',resolve)
  })
  const {port}=server.address()
  return {
    port,
    async close(){
      for(const timer of timers)clearTimeout(timer)
      timers.clear()
      for(const socket of sockets)socket.destroy()
      sockets.clear()
      await new Promise(resolve=>server.close(resolve))
    },
  }
}

export function parseSchedstat(text){
  const [cpuNs,waitNs]=text.trim().split(/\s+/).slice(0,2).map(Number)
  assert.ok(Number.isFinite(cpuNs)&&Number.isFinite(waitNs),'invalid schedstat: '+text)
  return [cpuNs/1e6,waitNs/1e6]
}

export function parseProcStatusMemory(text){
  const pick=label=>{
    const match=text.match(new RegExp(`^${label}:\\s+(\\d+)\\s+kB$`,'m'))
    return match?Number(match[1]):0
  }
  return {rssKiB:pick('VmRSS'),hwmKiB:pick('VmHWM')}
}

export async function readProcessMetrics(pid){
  const [mainSched,status,tasks]=await Promise.all([
    readFile(`/proc/${pid}/schedstat`,'utf8').catch(()=>null),
    readFile(`/proc/${pid}/status`,'utf8').catch(()=>null),
    readdir(`/proc/${pid}/task`).catch(()=>[]),
  ])
  const [mainCpuMs,mainRunQueueMs]=mainSched?parseSchedstat(mainSched):[0,0]
  let cpuMs=0,runQueueMs=0
  if(tasks.length){
    const threadStats=await Promise.all(
      tasks.map(tid=>readFile(`/proc/${pid}/task/${tid}/schedstat`,'utf8').catch(()=>null))
    )
    for(const raw of threadStats){
      if(!raw)continue
      const [c,w]=parseSchedstat(raw)
      cpuMs+=c
      runQueueMs+=w
    }
  }else{
    cpuMs=mainCpuMs
    runQueueMs=mainRunQueueMs
  }
  const mem=status?parseProcStatusMemory(status):{rssKiB:0,hwmKiB:0}
  return {
    cpuMs,runQueueMs,mainCpuMs,mainRunQueueMs,
    rssMiB:Number((mem.rssKiB/1024).toFixed(2)),
    hwmMiB:Number((mem.hwmKiB/1024).toFixed(2)),
  }
}

export function splitTicks(ticks,interval=100){
  const regular=[],checkpoint=[]
  for(const t of ticks){
    if(t.tick>0&&t.tick%interval===0)checkpoint.push(t)
    else regular.push(t)
  }
  return {
    regular,
    checkpoint,
    over100ms:ticks.filter(t=>t.totalMs>100).length,
    checkpointOver100ms:checkpoint.filter(t=>t.totalMs>100).length,
    regularOver100ms:regular.filter(t=>t.totalMs>100).length,
  }
}

// Benchmark rooms start at zero in a fresh directory. Only the most recent
// checkpoint in each slot survives rotation. Never count unrelated files.
export async function verifyAutosaves(primaryPath,data){
  const checks=new Map(data.replay.checks.map(c=>[c.tick,c.hash]))
  const expected=new Map(),verified=[]
  for(let tick=interval;tick<=data.game.tick;tick+=interval){
    assert.ok(checks.has(tick),'missing checkpoint '+tick)
    expected.set(kernel.save_slot(tick),tick)
  }
  for(let slot=1;slot<=slots;slot++){
    const tick=expected.get(slot)
    let raw
    try{
      raw=await readFile(primaryPath+'.auto-'+slot,'utf8')
    }catch(error){
      if(error.code==='ENOENT'&&tick===undefined)continue
      throw error
    }
    assert.ok(tick,'unexpected autosave '+slot)
    const snapshot=JSON.parse(raw)
    checkSave(snapshot)
    assert.equal(snapshot.game.tick,tick,'wrong autosave tick for slot '+slot)
    assert.equal(checksum(snapshot.game),checks.get(tick),'autosave differs from checkpoint '+tick)
    verified.push({slot,tick,bytes:Buffer.byteLength(raw)})
  }
  return verified
}
