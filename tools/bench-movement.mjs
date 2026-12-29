import {command,createGame,step} from '../src/sim.js'
import assert from 'node:assert/strict'
import {cpus} from 'node:os'

function run(count,bridge){
  const game=createGame(1)
  const columns=Math.ceil(Math.sqrt(count))
  const rows=Math.ceil(count/columns)
  // Remove starting towns and deposits to isolate the river crossing.
  const units=game.entities=Array.from({length:count},(_,i)=>({
    id:game.nextId++,type:i%2?'soldier':'villager',owner:0,hp:65,maxHp:65,
    x:-29+1.25*(i%columns-(Math.min(columns,count-Math.floor(i/columns)*columns)-1)/2),
    z:26+1.25*(Math.floor(i/columns)-(rows-1)/2),order:null,cooldown:0
  }))
  const ids=units.map(e=>e.id)
  const cpu=process.cpuUsage()
  assert.equal(command(game,0,{type:'move',ids,x:29,z:bridge?-26:26}),null)
  const slots=units.map(e=>({...e.order}))
  const arrival=[],idle=units.map(()=>0)
  let stalled=0,peak=0,overlap=0
  for(let tick=1;tick<=600&&arrival.filter(Boolean).length<count;tick++){
    const before=units.map(({x,z})=>({x,z}))
    const start=performance.now()
    step(game)
    peak=Math.max(peak,performance.now()-start)
    const occupied=new Set()
    for(const [i,e] of units.entries()){
      const cell=Math.round(e.x*1000)+','+Math.round(e.z*1000)
      if(occupied.has(cell))overlap++
      occupied.add(cell)
      if(arrival[i])continue
      if(!e.order){
        assert.ok(Math.hypot(e.x-slots[i].x,e.z-slots[i].z)<.011)
        arrival[i]=tick
      }else{
        idle[i]=e.x===before[i].x&&e.z===before[i].z?idle[i]+1:0
        if(idle[i]===10)stalled++
      }
    }
  }
  const elapsed=process.cpuUsage(cpu)
  assert.equal(arrival.filter(Boolean).length,count)
  arrival.sort((a,b)=>a-b)
  const pct=p=>arrival[Math.ceil(count*p)-1]
  return {count,bridge,first:arrival[0],median:pct(.5),p95:pct(.95),last:pct(1),stalled,overlap,
    cpuMs:(elapsed.user+elapsed.system)/1000,peakMs:peak}
}

console.log(process.version,cpus()[0].model)
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]
const results=[]
for(const bridge of [false,true])for(const count of [1,20,200]){
  run(count,bridge)
  const runs=Array.from({length:5},()=>run(count,bridge))
  const {cpuMs,peakMs,...metrics}=runs[0]
  for(const {cpuMs,peakMs,...other} of runs)assert.deepEqual(other,metrics)
  results.push({...metrics,cpuMs:median(runs.map(r=>r.cpuMs)).toFixed(2),peakMs:median(runs.map(r=>r.peakMs)).toFixed(2)})
}
console.table(results)
