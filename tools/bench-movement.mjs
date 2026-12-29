import {command,createGame,step} from '../src/sim.js'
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

function run(count,route,mode) {
  const counter=route==='counter', game=createGame(counter?2:1)
  if (mode==='new') game.movement=1
  else delete game.movement
  const groups=counter?[formation(game,count/2,0),formation(game,count/2,1)]:[formation(game,count,0)]
  const units=game.entities=groups.flat()
  const cpu=process.cpuUsage()
  const distances=proximity(units)
  const arrival=new Array(count).fill(null), idle=new Uint32Array(count), waited=new Uint32Array(count)
  const positions=new Float64Array(2*count), bytes=Buffer.from(positions.buffer)
  const path=createHash('sha256')
  const failures=[]
  let peak=0,stalled=0,longestWait=0,arrived=0,ticks=0,slots=[]
  try {
    for(const [owner,group] of groups.entries()){
      const error=command(game,owner,{type:'move',ids:group.map(e=>e.id),x:owner?-29:29,z:owner||route==='bank'?26:-26})
      if(error)throw Error('Move rejected for player '+owner+': '+error)
    }
    slots=units.map(e=>({x:e.order.x,z:e.order.z}))
    distances.measure(0)
    while (ticks<deadline&&arrived<count) {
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
        if(arrival[i]!==null) continue
        if(!e.order){
          if(Math.hypot(e.x-slots[i].x,e.z-slots[i].z)<.011) {
            arrival[i]=ticks
            arrived++
          }
        } else if(e.x===positions[i*2]&&e.z===positions[i*2+1]) {
          waited[i]++
          idle[i]++
          longestWait=Math.max(longestWait,idle[i])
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
    id:e.id,owner:e.owner,x:e.x,z:e.z,target:slots[i],waiting:waited[i],order:e.order?.type??null,
  }]:[])
  if(arrived!==count)failures.push('missed slots: '+missing.length)
  if(contacts)failures.push('centre distance below '+clearance)
  if(overlap)failures.push('duplicate positions')
  const stats={mode,route,count,arrived,first:times[0]??null,median:percentile(times,.5),
    p95:percentile(times,.95),last:times.at(-1)??null,stalled,waitP95:percentile(waits,.95),
    waitMax:waits.at(-1),longestWait,minDistance,contacts,overlap}
  path.update(JSON.stringify(units.map(e=>[e.x,e.z])))
  return {stats,failures,ticks,pair,missing:missing.slice(0,8),digest:path.digest('hex'),
    cpuMs:(elapsed.user+elapsed.system)/1000,peakMs:peak}
}

console.log(process.version,cpus()[0].model,'10 Hz, ticks, total unit count, contacts = pair-ticks')
const results=[]
for(const route of ['bank','bridge','counter'])for(const count of route==='counter'?[20,200]:[1,20,200]){
  for(const mode of ['old','new']){
    run(count,route,mode)
    const runs=Array.from({length:5},()=>run(count,route,mode))
    const {stats,failures,ticks,pair,missing,digest}=runs[0]
    const stable=runs.every(r=>r.digest===digest&&JSON.stringify(r.stats)===JSON.stringify(stats))
    const row={...stats,stable,cpuMs:median(runs.map(r=>r.cpuMs)).toFixed(2),
      peakMs:median(runs.map(r=>r.peakMs)).toFixed(2)}
    results.push(row)
    if(!stable||runs.some(r=>r.failures.length)){
      const details=stable?{...row,failures,ticks,pair,missing}:runs
      if(mode==='new'||!stable)console.error(JSON.stringify(details))
      if(mode==='new'||!stable)process.exitCode=1
    }
  }
}
console.table(results)
