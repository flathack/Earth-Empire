import assert from 'node:assert/strict'
import {cpus} from 'node:os'
import {readFileSync} from 'node:fs'
import {createGame,command,step} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {checksum} from '../src/replay.js'
import {kernel} from '../web/kernel.js'
import {buildings,footprint} from '../web/construction.js'
import {landPoint,landSegment,terrainSite} from '../web/terrain-rules.js'
import {formation} from '../src/traffic.js'

// Eight groups move across the inland sea, each past a row of eight houses.
// Keep the original towns, barracks, citizens, wildlife and resources.
// The two seeds share one WASM instance. Alternate rooms at every tick.
const groupSize=Number(process.argv[2]??8)
assert.ok(Number.isInteger(groupSize)&&groupSize>=8&&groupSize<=32,'expected 8–32 soldiers per seat')
const revision=process.env.MARCH_REVISION
if(revision!==undefined)assert.ok(['1','2','3'].includes(revision),'expected MARCH_REVISION=1, 2 or 3')
const mode=process.env.MARCH_MODE??'formation'
assert.ok(['formation','scatter','engage','retarget'].includes(mode),'expected formation, scatter, engage or retarget')
// Linux schedstat counts runnable time waiting for the CPU, not time spent
// sleeping. process.cpuUsage also includes Node's auxiliary threads.
function scheduler(){
  if(process.platform!=='linux')return null
  try{
    const [running,waiting]=readFileSync('/proc/thread-self/schedstat','utf8').trim().split(/\s+/).map(Number)
    if(running>0&&waiting>=0)return {running,waiting}
  }catch{/* procfs may be unavailable in containers */}
  return null
}
const memory=()=>kernel.memory.buffer.byteLength/1048576
const before=memory()

function room(seed){
  const game=createGame(8,{mapType:'generated',terrainKind:1,mapSize:7,seed})
  assert.ok([2,3].includes(game.marchRouting),'unexpected routing revision')
  if(revision!==undefined){
    assert.ok(Number(revision)<=game.marchRouting,'requested newer revision than available')
    game.marchRouting=Number(revision)
  }
  const armies=game.players.map((_,owner)=>{
    const home=game.entities.find(e=>e.owner===owner&&e.type==='town')
    const template=game.entities.find(e=>e.owner===owner&&e.type==='soldier')
    const x=365*Math.sign(home.x),z=365*Math.sign(home.z)
    const r=Math.hypot(x,z),dx=x/r,dz=z/r
    for(let i=0;i<8;i++){
      const side=(i-3.5)*3.75,hp=buildings.house.hp
      const house={id:game.nextId++,type:'house',owner,x:x-12*dx-side*dz,z:z-12*dz+side*dx,
        hp,maxHp:hp,queue:[],buildLeft:0}
      assert.ok(terrainSite(game.settings,house.x,house.z,footprint(house)))
      game.entities.push(house)
    }
    const start=formation(groupSize,x,z,game.movement,game.settings)
    const units=Array.from({length:groupSize},(_,i)=>({...template,id:game.nextId++,...start(i)}))
    game.entities.push(...units)
    const cmd={type:'move',ids:units.map(u=>u.id),x:-x+.375,z:-z-.375}
    const end=formation(groupSize,cmd.x,cmd.z,game.movement,game.settings)
    const orders=units.map((unit,i)=>{
      // Scatter goals on a 25 x 32 m grid. Alternating retargets keep
      // at least 16 m separation, beyond revision 2's 12 m join radius.
      const goals=mode==='formation'?[end(i)]:Array.from({length:mode==='retarget'?2:1},(_,phase)=>{
        const depth=398+25*Math.floor(i/8),side=(i%8-3.5)*32+phase*16
        return {x:-depth*dx-side*dz+.375,z:-depth*dz+side*dx-.375}
      })
      for(const goal of goals){
        assert.ok(landPoint(game.settings,unit.x,unit.z,.35)&&landPoint(game.settings,goal.x,goal.z,.35))
        assert.ok(!landSegment(game.settings,unit,goal))
      }
      const commands=goals.map(goal=>({type:'move',ids:[unit.id],...goal,engage:mode==='engage'}))
      return {unit,goal:goals[0],origin:start(i),commands}
    })
    return {owner,orders,cmd}
  })
  const orders=armies.flatMap(a=>a.orders)
  return {game,armies,orders,fog:updateVision(game),pending:orders.length,stationary:orders.length,ticks:[]}
}

function advance(room){
  const {game,armies,ticks}=room
  // Retarget only soldiers still waiting for a route. After 16 changes,
  // let the queue drain. No soldier with an assigned route is interrupted.
  const inputs=[]
  if(!ticks.length||mode==='retarget'&&ticks.length<=16){
    for(const army of armies){
      if(mode==='formation')inputs.push([army.owner,army.cmd])
      else for(const entry of army.orders){
        if(entry.path||entry.movedAt)continue
        const cmd=entry.commands[ticks.length%entry.commands.length]
        entry.goal={x:cmd.x,z:cmd.z}
        inputs.push([army.owner,cmd])
      }
    }
  }
  const scheduled=scheduler()
  const start=process.cpuUsage()
  const t=performance.now()
  for(const [owner,cmd] of inputs)room.error??=command(game,owner,cmd)
  step(game)
  room.fog=updateVision(game,room.fog)
  const ms=performance.now()-t
  const {user,system}=process.cpuUsage(start)
  const current=scheduler()
  const stat=current&&scheduled?{mainMs:(current.running-scheduled.running)/1e6,waitMs:(current.waiting-scheduled.waiting)/1e6}:{}
  ticks.push({ms,cpuMs:(user+system)/1000,MiB:memory(),inputs:inputs.length,...stat})
}

function inspect(room){
  const {game,orders,ticks}=room
  assert.equal(room.error,null)
  for(const entry of orders){
    const {unit,goal,origin}=entry
    if(!entry.movedAt&&(unit.x!==origin.x||unit.z!==origin.z)){
      entry.movedAt=game.tick
      room.stationary--
    }
    const order=unit.order
    assert.equal(order?.type,'move')
    assert.equal(!!order.engage,mode==='engage')
    assert.equal(order.x,goal.x)
    assert.equal(order.z,goal.z)
    if(entry.path||!order.path?.length)continue
    // A* stores the last approach point first. Save a copy before step()
    // consumes more waypoints while the rest of the formation is waiting.
    assert.ok(order.path.length>300)
    assert.ok(Math.hypot(order.path[0].x-goal.x,order.path[0].z-goal.z)<=5)
    entry.path=order.path.slice()
    room.pending--
  }
  ticks.at(-1).pending=room.pending
  if(!room.pending)room.routedAt??=game.tick
  assert.ok(ticks.length<=orders.length*2,'route queue did not drain or units did not start moving')
}

// Independently check every leg after timing, including the final approach
// to the exact formation slot. A centre-line test misses grazing collisions.
function verify(game,orders){
  const sites=game.entities.filter(e=>['town','house','barracks'].includes(e.type))
    .map(e=>({x:e.x,z:e.z,r:footprint(e)+.35}))
  for(const {origin,path,goal} of orders){
    let a=origin
    for(const b of [...path].reverse().concat(goal)){
      assert.ok(landSegment(game.settings,a,b),'route crosses water')
      const dx=b.x-a.x,dz=b.z-a.z
      for(const {x,z,r} of sites){
        if(x<Math.min(a.x,b.x)-r||x>Math.max(a.x,b.x)+r||
           z<Math.min(a.z,b.z)-r||z>Math.max(a.z,b.z)+r)continue
        const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)))
        assert.ok(Math.hypot(a.x+t*dx-x,a.z+t*dz-z)>=r-1e-9,'route crosses building')
      }
      a=b
    }
  }
}

function timing(ticks){
  const sorted=ticks.map(t=>t.ms).sort((a,b)=>a-b)
  const percentile=q=>Number(sorted[Math.ceil(sorted.length*q)-1].toFixed(2))
  const sum=key=>Number(ticks.reduce((total,t)=>total+t[key],0).toFixed(2))
  const max=key=>Number(Math.max(...ticks.map(t=>t[key])).toFixed(2))
  const sched=ticks.every(t=>Number.isFinite(t.waitMs))?
    {mainMs:sum('mainMs'),schedulerWaitMs:sum('waitMs'),maxSchedulerWaitMs:max('waitMs')}:{schedulerWaitMs:null}
  return {ticks:ticks.length,inputs:sum('inputs'),medianMs:percentile(.5),p95Ms:percentile(.95),maxMs:percentile(1),
    over100ms:sorted.filter(ms=>ms>100).length,maxCpuMs:max('cpuMs'),elapsedMs:sum('ms'),processCpuMs:sum('cpuMs'),...sched}
}

const rooms=[room(42),room(43)],combined=[]
// Keep both rooms running even when one formation finishes planning earlier.
// Inspect paths and positions only after both rooms have completed the tick.
while(rooms.some(r=>r.pending||r.stationary)){
  for(const r of rooms)advance(r)
  const [a,b]=rooms.map(r=>r.ticks.at(-1))
  combined.push({ms:a.ms+b.ms,cpuMs:a.cpuMs+b.cpuMs,inputs:a.inputs+b.inputs,
    mainMs:a.mainMs+b.mainMs,waitMs:a.waitMs+b.waitMs})
  for(const r of rooms)inspect(r)
}
console.log(cpus()[0].model,process.version,{mode,groupSize,rooms:rooms.length,initialMiB:before})
console.log({combined:timing(combined)})
for(const {game,orders,armies,ticks,routedAt} of rooms){
  verify(game,orders)
  const paths=orders.map(({origin,goal,path})=>[origin,goal,path])
  const movedBySeat=armies.map(({owner,orders})=>{
    const moved=orders.map(e=>e.movedAt).sort((a,b)=>a-b)
    return {seat:owner+1,firstTick:moved[0],medianTick:(moved[Math.floor((moved.length-1)/2)]+moved[Math.floor(moved.length/2)])/2,lastTick:moved.at(-1)}
  })
  // A continuously waiting seat must get a first turn within one full
  // rotation, even while the other seats issue replacements every tick.
  const latestFirstTick=Math.max(...movedBySeat.map(s=>s.firstTick))
  assert.ok(latestFirstTick<=armies.length,'a seat did not start in the first rotation')
  console.log({seed:game.settings.seed,routing:game.marchRouting,paths:paths.length,latestFirstTick,
    digest:checksum(paths),...timing(ticks),routedAt,pending:ticks.map(t=>t.pending),
    movedBySeat,peakMiB:Math.max(...ticks.map(t=>t.MiB))})
}
