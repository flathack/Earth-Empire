import {command,createGame,step} from '../src/sim.js'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {cpus} from 'node:os'
import {createHash} from 'node:crypto'

const deadline=600, spacing=1.25, clearance=.7, epsilon=1e-8
const percentile=(sorted,p)=>sorted[Math.ceil(sorted.length*p)-1]??null
const median=values=>percentile(values.sort((a,b)=>a-b),.5)

function formation(game,count,owner) {
  const columns=Math.ceil(Math.sqrt(count)), rows=Math.ceil(count/columns)
  const side=owner===0?1:-1
  return Array.from({length:count},(_,i)=>({
    id:game.nextId++,type:i%2?'soldier':'villager',owner,hp:65,maxHp:65,
    x:-29*side+spacing*(i%columns-(Math.min(columns,count-Math.floor(i/columns)*columns)-1)/2),
    z:26*side+spacing*(Math.floor(i/columns)-(rows-1)/2),order:null,cooldown:0
  }))
}

// Equal spacing in the starting grid gives an upper bound of 1.25 on the
// global minimum. A closer pair must share a bucket or neighbour one.
// Keep exact unrounded coordinates for distance, including stationary troops.
function proximity(units) {
  const width=Math.ceil(100/spacing)+3
  const head=new Int32Array(width*width), next=new Int32Array(units.length)
  const offsets=[-width-1,-width,-width+1,-1,0,1,width-1,width,width+1]
  let closest=Infinity,pair=null,contacts=0,overlap=0
  function measure(tick) {
    head.fill(-1)
    const occupied=new Set()
    for (const [i,e] of units.entries()) {
      if (!(Math.abs(e.x)<=50&&Math.abs(e.z)<=50)) throw Error('Invalid map position for '+e.id)
      const key=Math.round(e.x*1000)*100001+Math.round(e.z*1000)
      if (tick&&occupied.has(key)) overlap++
      occupied.add(key)
      const cell=1+Math.floor((e.x+50)/spacing)+width*(1+Math.floor((e.z+50)/spacing))
      for (const offset of offsets) {
        for(let j=head[cell+offset];j!==-1;j=next[j]) {
          const other=units[j]
          const d2=(e.x-other.x)**2+(e.z-other.z)**2
          if(d2<(clearance-epsilon)**2)contacts++
          if(d2<closest) {
            closest=d2
            pair={tick,ids:[e.id,other.id],positions:[[e.x,e.z],[other.x,other.z]]}
          }
        }
      }
      next[i]=head[cell]
      head[cell]=i
    }
  }
  return {measure,stats:()=>({minDistance:pair?Math.sqrt(closest):null,pair,contacts,overlap})}
}

function run(count,route,mode,startTick=null) {
  const delayed=route==='delayed', counter=route==='counter'||delayed, game=createGame(counter?2:1)
  if (mode==='v6') game.movement=6
  else if (mode==='v5') game.movement=5
  else if (mode==='v3') game.movement=3
  else if (mode==='v1') game.movement=1
  else if (mode==='old') delete game.movement
  const groups=counter?[formation(game,count/2,0),formation(game,count/2,1)]:[formation(game,count,0)]
  // The late group starts close enough to meet the first column while
  // some of its members are still crossing. Both groups have legal spawns.
  if(delayed)for(const e of groups[1]){e.x-=17;e.z+=12}
  const units=game.entities=groups.flat()
  const cpu=process.cpuUsage()
  const distances=proximity(units)
  const arrival=new Array(count).fill(null), idle=new Uint32Array(count), waited=new Uint32Array(count)
  const positions=new Float64Array(2*count), bytes=Buffer.from(positions.buffer)
  const path=createHash('sha256')
  const failures=[]
  let peak=0,stalled=0,longestWait=0,arrived=0,ticks=0,lateStart=null
  let pause=null
  const slots=new Map()
  try {
    function send(owner){
      const group=groups[owner]
      const error=command(game,owner,{type:'move',ids:group.map(e=>e.id),x:owner?-29:29,z:owner||route==='bank'?26:-26})
      if(error)throw Error('Move rejected for player '+owner+': '+error)
      for(const e of group)slots.set(e,{x:e.order.x,z:e.order.z})
    }
    send(0)
    if(counter&&!delayed)send(1)
    distances.measure(0)
    while (ticks<(startTick!==null&&mode==='v3'?900:deadline)&&arrived<count) {
      if(delayed&&lateStart===null&&(startTick===null?groups[0].some(e=>Math.abs(e.z)<4):ticks===startTick)){
        lateStart=ticks
        send(1)
      }
      for(let i=0;i<count;i++){
        positions[i*2]=units[i].x
        positions[i*2+1]=units[i].z
      }
      path.update(bytes)
      const start=performance.now()
      step(game)
      peak=Math.max(peak,performance.now()-start)
      ticks++
      distances.measure(ticks)
      for (const [i,e] of units.entries()) {
        if(arrival[i]!==null||!slots.has(e)) continue
        if(!e.order){
          if(Math.hypot(e.x-slots.get(e).x,e.z-slots.get(e).z)<.011) {
            arrival[i]=ticks
            arrived++
          }
        } else if(e.x===positions[i*2]&&e.z===positions[i*2+1]) {
          waited[i]++
          idle[i]++
          if(idle[i]>longestWait){
            longestWait=idle[i]
            pause={id:e.id,owner:e.owner,x:e.x,z:e.z,start:ticks-idle[i]+1,end:ticks}
            if(startTick!==null){
              pause.nearby=units.filter(other=>other!==e&&Math.hypot(e.x-other.x,e.z-other.z)<1.16)
                .map(({id,owner,x,z,order})=>({id,owner,x,z,goal:order&&[order.x,order.z]}))
            }
          }
          if(idle[i]===10)stalled++
        } else idle[i]=0
      }
    }
  } catch(error) {
    failures.push(String(error))
  }
  const elapsed=process.cpuUsage(cpu)
  const {minDistance,pair,contacts,overlap}=distances.stats()
  const times=arrival.filter(t=>t!==null).sort((a,b)=>a-b)
  const waits=[...waited].sort((a,b)=>a-b)
  const missing=units.flatMap((e,i)=>arrival[i]===null?[{
    id:e.id,owner:e.owner,x:e.x,z:e.z,target:slots.get(e),waiting:waited[i],order:e.order?.type??null,
  }]:[])
  if(arrived!==count)failures.push('missed slots: '+missing.length)
  if(delayed&&lateStart===null)failures.push('no in-progress crossing')
  if(contacts)failures.push('centre distance below '+clearance)
  if(overlap)failures.push('duplicate positions')
  const stats={mode,route,count,lateStart,arrived,first:times[0]??null,median:percentile(times,.5),
    p95:percentile(times,.95),last:times.at(-1)??null,stalled,waitP95:percentile(waits,.95),
    waitMax:waits.at(-1),longestWait,minDistance,contacts,overlap}
  // Compare only positions across releases. Host metadata and entity IDs
  // have changed since fd037a0, while formation order remains stable.
  const positionsHash=path.copy().update(JSON.stringify(units.map(e=>[e.x,e.z]))).digest('hex')
  path.update(JSON.stringify(game))
  return {stats,failures,ticks,pair,pause,positionsHash,missing:missing.slice(0,8),digest:path.digest('hex'),
    cpuMs:(elapsed.user+elapsed.system)/1000,peakMs:peak}
}

// Copy this file to both checkouts. Alternate processes between builds
// without rebuilding the kernel or running unrelated suites in between.
if(process.argv[2]==='--reservations'){
  for(const route of ['bank','bridge','counter','delayed']){
    for(let i=0;i<3;i++)run(200,route,'new')
    for(let i=0;i<11;i++){
      const r=run(200,route,'new')
      assert.deepEqual(r.failures,[])
      console.log(JSON.stringify({version:process.argv[3],route,ms:r.cpuMs,digest:r.digest}))
    }
  }
  process.exit(0)
}

function regression(sample){
  const {lateStart:start,arrived,last,longestWait}=sample.stats
  assert.deepEqual(sample.failures,[])
  return {start,arrived,last,longestWait,positionsHash:sample.positionsHash}
}

// Copy this script into the archived project to measure the old engine.
if(process.argv[2]==='--reference'){
  assert.equal(createGame(2).movement,3)
  const runs=Array.from({length:11},(_,i)=>regression(run(200,'delayed','v3',50+5*i)))
  console.log(JSON.stringify(runs,null,2))
  process.exit(0)
}
const reference=JSON.parse(readFileSync(new URL('./delays-fd037a0.json',import.meta.url),'utf8'))
assert.equal(reference.length,11)

console.log(process.version,cpus()[0].model,'10 Hz, ticks, total unit count, contacts = pair-ticks')
const results=[],traces=[]
for(const route of ['bank','bridge','counter','delayed'])for(const count of ['counter','delayed'].includes(route)?[20,200]:[1,20,200]){
  let baseline,previous
  for(const mode of ['old','v1','v3','v5','v6','new']){
    run(count,route,mode)
    const runs=Array.from({length:5},()=>run(count,route,mode))
    const {stats,failures,ticks,pair,missing,digest}=runs[0]
    if(mode==='v5')baseline=stats.last
    if(mode==='v6')previous=runs[0].positionsHash
    if(mode==='new')assert.equal(runs[0].positionsHash,previous,route+' '+count+' changed from v6')
    if(mode==='new'&&route==='bridge'&&count===200&&stats.last>=baseline)
      failures.push('last arrival did not improve on v5: '+baseline)
    const stable=runs.every(r=>r.digest===digest&&JSON.stringify(r.stats)===JSON.stringify(stats))
    const row={...stats,stable,cpuMs:median(runs.map(r=>r.cpuMs)).toFixed(2),
      peakMs:median(runs.map(r=>r.peakMs)).toFixed(2)}
    results.push(row)
    traces.push({mode,route,count,digest,positionsHash:runs[0].positionsHash,peakMs:Math.max(...runs.map(r=>r.peakMs))})
    if(!stable||runs.some(r=>r.failures.length)){
      const details=stable?{...row,failures,ticks,pair,missing}:runs
      if(mode==='new'||!stable)console.error(JSON.stringify(details))
      if(mode==='new'||!stable)process.exitCode=1
    }
  }
}
console.table(results)

// A nearby second group starts while the initial column approaches or
// crosses the bridge. v3 may need 900 ticks to capture its former bottleneck.
const timings=[]
for(let start=50;start<=100;start+=5){
  const old=run(200,'delayed','v3',start)
  assert.deepEqual(regression(old),reference[timings.length])
  const a=run(200,'delayed','new',start)
  const b=run(200,'delayed','new',start)
  assert.equal(a.positionsHash,run(200,'delayed','v6',start).positionsHash,'v6 delayed '+start)
  const {arrived,last,contacts,longestWait,minDistance}=a.stats
  for(const sample of [old,a])traces.push({mode:sample.stats.mode,route:'delayed',count:200,start,positionsHash:sample.positionsHash,pause:sample.pause,digest:sample.digest})
  timings.push({start,arrived,oldLast:old.stats.last,last,oldWait:old.stats.longestWait,
    longestWait,minDistance,contacts,stable:a.digest===b.digest})
  if(a.failures.length||b.failures.length||a.digest!==b.digest||last>=deadline||longestWait>6){
    console.error(JSON.stringify({start,errors:a.failures,missing:a.missing,last,longestWait,pause:a.pause}))
    process.exitCode=1
  }
}
console.table(timings)
if(Math.max(...timings.map(t=>t.longestWait))>=Math.max(...timings.map(t=>t.oldWait))){
  console.error('Longest pause did not improve over version 3')
  process.exitCode=1
}

// Optional report for comparing paths across ports independently of timing.
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({results,timings,traces})+'\n')
