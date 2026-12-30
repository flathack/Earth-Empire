import {command,createGame,step} from '../src/sim.js'
import {worldSize} from '../web/terrain-rules.js'
import {createHash} from 'node:crypto'
import {cpus} from 'node:os'
import assert from 'node:assert/strict'

// Issue four independent formation orders within a single simulation tick.
// The armies start on opposing shores, outside melee and sight range.
const settings={mapType:'generated',terrainKind:1,mapSize:7,seed:42}
const median=values=>values.toSorted((a,b)=>a-b)[Math.floor(values.length/2)].toFixed(2)
function march(cold,paced=true){
  if(cold)worldSize({...settings,mapPlayers:4,seed:44})
  if(cold)worldSize({...settings,mapPlayers:4,seed:43})
  const game=createGame(4,settings)
  if(paced)game.marchRouting=1 // historical digest before shared routes
  else delete game.marchRouting
  const armies=game.players.map((_,owner)=>{
    const x=[-365,365,0,0][owner],z=[0,0,-365,365][owner]
    const units=Array.from({length:4},(_,i)=>({
      id:game.nextId++,type:'soldier',owner,hp:65,maxHp:65,
      x:x+1.25*(i%2-.5),z:z+1.25*((i>>1)-.5),order:null,cooldown:0
    }))
    return {owner,units,cmd:{type:'move',ids:units.map(u=>u.id),x:-x+.375,z:-z-.375}}
  })
  game.entities=armies.flatMap(a=>a.units)
  const begin=performance.now()
  for(const a of armies)assert.equal(command(game,a.owner,a.cmd),null)
  const routes=[],times=[]
  for(let i=0;i<(paced?4:1);i++){
    const start=i?performance.now():begin
    step(game)
    times.push(performance.now()-start)
    game.entities.forEach((unit,j)=>{
      if(unit.order?.path)routes[j]??=unit.order.path.slice()
    })
  }
  const ms=Math.max(...times)
  assert.ok(routes.length===16&&routes.every(r=>r?.length>300))
  return {ms,digest:createHash('sha256').update(JSON.stringify(routes)).digest('hex')}
}
console.log(cpus()[0].model,process.version)
const {digest}=march(true,false)
// Ordered waypoints for the original A* on d9af28a.
assert.equal(digest,'8382201290f7eca9d4e07410b5cd1de1911c5047024b875d49166fed4c0bf6d5')
console.log('16 paths',digest)
const first=[],repeat=[]
for(let i=0;i<5;i++){
  for(const cold of [true,false]){
    const run=march(cold)
    assert.equal(run.digest,digest)
    if(cold)first.push(run.ms)
    else repeat.push(run.ms)
  }
}
console.table({newMap:median(first),sameMap:median(repeat)})

// An optional previous release kernel checks whole paths, including null
// results, on both surfaces. Instantiate separate modules to isolate state.
if(process.argv[2]){
  const {readFileSync}=await import('node:fs')
  const load=async path=>(await WebAssembly.instantiate(readFileSync(path))).instance.exports
  const old=await load(process.argv[2]),current=await load(new URL('../web/earth_sim.wasm',import.meta.url))
  let count=0,detours=0,unreachable=0
  for(let k=0;k<7;k++)for(const size of [0,2,6,7])for(const seats of [2,8]){
    const width=old.terrain_open(k,size,seats,42),half=width/2
    assert.equal(current.terrain_open(k,size,seats,42),width)
    for(const water of [false,true]){
      const points=[]
      for(let i=0;i<64;i++){
        const x=half*((i%8)-3.5)/4+.13,z=half*((i>>3)-3.5)/4-.72
        if(old.terrain_surface(x,z,water?.4:.35,water))points.push([x,z])
      }
      if(points.length<3)continue
      for(const [a,b] of [[points[0],points.at(-1)],[points.at(-1),points[1]],[points[1],points.at(-2)]]){
        const path=engine=>{
          const ptr=engine.terrain_blocks(1)
          new Float64Array(engine.memory.buffer,ptr,3).set([(a[0]+b[0])/2,(a[1]+b[1])/2,2])
          const n=engine.terrain_path(...a,...b,water)
          return n<0?null:Array.from(new Float64Array(engine.memory.buffer,engine.terrain_waypoints(),2*n))
        }
        const result=path(old)
        assert.deepEqual(result,path(current),JSON.stringify({k,size,seats,water,a,b}))
        count++
        if(result===null)unreachable++
        else if(result.length)detours++
      }
    }
  }
  console.log({count,detours,unreachable})
}
