import assert from 'node:assert/strict'
import {cpus} from 'node:os'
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
const memory=()=>kernel.memory.buffer.byteLength/1048576
const before=memory()

function room(seed){
  const game=createGame(8,{mapType:'generated',terrainKind:1,mapSize:7,seed})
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
      const goal=end(i)
      assert.ok(landPoint(game.settings,unit.x,unit.z,.35)&&landPoint(game.settings,goal.x,goal.z,.35))
      assert.ok(!landSegment(game.settings,unit,goal))
      return {unit,goal,origin:start(i)}
    })
    return {owner,orders,cmd}
  })
  const orders=armies.flatMap(a=>a.orders)
  return {game,armies,orders,fog:updateVision(game),pending:orders.length,ticks:[]}
}

function advance(room){
  const {game,armies,orders,ticks}=room
  const start=process.cpuUsage()
  const t=performance.now()
  if(!ticks.length)for(const {owner,cmd} of armies)assert.equal(command(game,owner,cmd),null)
  step(game)
  room.fog=updateVision(game,room.fog)
  const ms=performance.now()-t
  const {user,system}=process.cpuUsage(start)
  for(const entry of orders){
    const {unit,goal}=entry
    const order=unit.order
    assert.equal(order?.type,'move')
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
  ticks.push({ms,cpuMs:(user+system)/1000,pending:room.pending,MiB:memory()})
  assert.ok(ticks.length<=orders.length*2,'route queue did not drain')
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

const rooms=[room(42),room(43)]
while(rooms.some(r=>r.pending))for(const r of rooms)if(r.pending)advance(r)
console.log(cpus()[0].model,process.version,{groupSize,rooms:rooms.length,initialMiB:before})
for(const {game,orders,ticks} of rooms){
  verify(game,orders)
  const sorted=ticks.map(t=>t.ms).sort((a,b)=>a-b)
  const percentile=q=>Number(sorted[Math.ceil(sorted.length*q)-1].toFixed(2))
  const paths=orders.map(({origin,goal,path})=>[origin,goal,path])
  console.log({seed:game.settings.seed,routing:game.marchRouting??0,paths:paths.length,
    digest:checksum(paths),ticks:ticks.length,pending:ticks.map(t=>t.pending),
    medianMs:percentile(.5),p95Ms:percentile(.95),maxMs:percentile(1),
    maxCpuMs:Math.max(...ticks.map(t=>t.cpuMs)),
    peakMiB:Math.max(...ticks.map(t=>t.MiB))})
}
