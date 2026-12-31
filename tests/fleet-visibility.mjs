import {orderLanding,approachShore} from '../src/transport.js'
import assert from 'node:assert/strict'
import {createGame,step,command} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {shipContact} from '../src/ship-contact.js'
import {kernel} from '../web/kernel.js'

// A synthetic sight workload, independent of the water mask. Each opposing
// fleet has surface vessels and submarines sharing the same observation area.
const game=createGame(8,{mapType:'generated',terrainKind:1,mapSize:8,seed:42,startEpoch:13})
const fleet=[],watch=[]
for(let i=0;i<256;i++){
  const x=(i%16-8)*100,z=(Math.floor(i/16)-8)*100
  watch.push({id:i+1,type:i%3===0?'tower':'villager',owner:i%8,x,z,hp:100,maxHp:100})
  for(let j=0;j<7;j++)fleet.push({
    type:'boat',owner:(i+j+1)%8,id:300+fleet.length,hp:100,maxHp:100,x:x+j+1,z:z+2,
    ...j%2?{hunter:true,hunterLevel:0}:{level:0}
  })
}
game.entities=[...watch,...fleet]
const fog=updateVision(game)
const times=[]
for(let round=0;round<12;round++)for(let owner=0;owner<8;owner++){
  const view=playerView(game,owner,fog[owner])
  const publicIds=view.entities.filter(e=>e.type==='boat').map(e=>e.id)
  const start=performance.now()
  const ships=fleet.filter(shipContact(game,owner))
  if(round>=2)times.push(performance.now()-start)
  assert.deepEqual(ships.map(e=>e.id),publicIds)
  assert.ok(ships.some(e=>e.owner!==owner&&e.hunter))
  assert.ok(ships.length<fleet.length)
}
times.sort((a,b)=>a-b)
console.log({ships:fleet.length,seats:8,medianMs:times[39],p95Ms:times[75]})

// Two mutually pursuing rafts must still reach the weapon envelope, even
// when their combined turning circles exceed the weapon's maximum range.
for(const profile of ['EE','AoC']){
  const duel=createGame(2,{profile,mapType:'generated',terrainKind:1,mapSize:2,seed:42,startEpoch:13})
  const pair=[0,1].map(owner=>({type:'boat',warRaft:true,owner,id:duel.nextId++,x:-36+10*owner,
    z:4.78,hp:220,maxHp:220,cooldown:0,order:null}))
  duel.entities.push(...pair)
  for(const boat of pair)assert.equal(command(duel,boat.owner,
    {type:'attack',ids:[boat.id],target:pair[1-boat.owner].id}),null)
  for(let i=0;i<100&&pair.some(e=>e.hp===220);i++)step(duel)
  assert.ok(pair.every(e=>e.hp>0&&e.hp<220))
  const distance=Math.hypot(pair[0].x-pair[1].x,pair[0].z-pair[1].z)
  assert.ok(distance>2.5&&distance<=kernel.raft_range())
  console.log(profile,{distance,range:kernel.raft_range()})
}

// An enemy occupying the sole landing approach must not disclose whether
// it is idle, holds a private departure order, or is simply out of sight.
function approach(visible,order){
  const g=createGame(2,{mapType:'generated',terrainKind:1,mapSize:2,seed:42,startEpoch:13})
  const ship={id:1001,owner:0,type:'boat',transport:true,x:-47.15,z:4.78,hp:100,passengers:[{id:1002,type:'villager',owner:0,hp:50}]}
  const foreign={id:1003,owner:1,type:'boat',hp:100,x:-26.4820664196619,z:35.7770664196619,order}
  g.entities=[ship,foreign]
  if(visible)g.entities.push({type:'villager',owner:0,id:1004,hp:50,x:-30.724,z:40.019})
  assert.equal(orderLanding(g,[ship],{x:-30.724,z:40.019}),null)
  approachShore(g,ship)
  assert.equal(ship.passengers.length,1)
  assert.equal(ship.order.retryAt,visible?g.tick+10:undefined)
  return ship.order
}
for(const visible of [false,true]){
  assert.deepEqual(approach(visible,null),approach(visible,{type:'move',x:-18,z:4.78}))
}
