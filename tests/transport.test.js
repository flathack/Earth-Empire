import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame,contenders} from '../src/sim.js'
import {updateVision,playerView} from '../src/visibility.js'
import {recordFrom,recordOrder,replay,checksum,checkpoint} from '../src/replay.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {population} from '../web/population.js'
import {completeUpgrade,equip} from '../src/army.js'
import {catalogue} from '../web/army.js'

function crossing(profile='EE'){
  const game=createGame(2,{profile})
  const data={game,seats:['a','b'],version:1,fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  function send(cmd){
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,data.replay.orders.length+1,cmd)
  }
  function advance(n){
    for(let i=0;i<n;i++){
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
  }
  send({type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891})
  advance(120)
  const dock=game.entities.at(-1),order={type:'train',kind:'transport',ids:[dock.id]}
  send(order)
  assert.equal(population(game,0).reserved,1)
  assert.equal(game.players[0].wood,275)
  send({...order,type:'cancel'})
  assert.equal(game.players[0].wood,375)
  send(order)
  advance(60)
  const boat=game.entities.at(-1)
  assert(boat.transport)
  assert.equal(boat.hp,240)
  return {game,data,send,advance,boat,dock}
}

for(const profile of ['EE','AoC']){
  test(profile+' load, cross, save mid-route, rejoin and land the same citizen',()=>{
    const {game,data,boat,send,advance}=crossing(profile)
    const pop=population(game,0)
    send({type:'board',ids:[3],target:boat.id})
    assert.deepEqual(population(game,0),pop)
    assert.equal(command(game,0,{type:'move',ids:[3],x:20,z:20}),'ownership')
    assert.equal(command(game,0,{type:'gather',ids:[boat.id],target:-2}),'unit')
    assert.equal(command(game,0,{type:'move',ids:[boat.id],x:14,z:1}),'water')
    send({type:'move',ids:[boat.id],x:-24,z:-1.6})
    advance(20)
    assert(boat.order)
    assert.equal(command(game,0,{type:'disembark',ids:[boat.id],x:-24,z:-5}),'hold')
    const {payload,format}=encodeMatch(data)
    const restored=JSON.parse(JSON.stringify({...payload,format}))
    checkSave(restored)
    assert.equal(restored.format.components.transport,1)
    assert.equal(restored.game.entities.find(e=>e.id===boat.id).passengers[0].id,3)
    const all={vision:'2'.repeat(10000),known:[]}
    for(const seat of [0,1]){
      const view=playerView(game,seat,all)
      assert(!view.entities.some(e=>e.id===3))
      const vessel=view.entities.find(e=>e.id===boat.id)
      assert.equal(vessel.transport,true)
      assert.equal('passengers' in vessel,seat===0)
    }
    advance(110)
    assert.equal(boat.order,null)
    const land={type:'disembark',ids:[boat.id],x:-24.25,z:-5.234}
    send(land)
    advance(1)
    const citizen=game.entities.find(e=>e.id===3)
    assert.deepEqual([citizen.x,citizen.z],[land.x,land.z])
    assert.equal(boat.passengers.length,0)
    assert.deepEqual(population(game,0),pop)
    for(let i=0;i<110;i++)step(restored.game)
    assert.equal(command(restored.game,0,land),null)
    step(restored.game)
    assert.equal(checksum(game),checksum(restored.game))
    assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  })
}

test('boarding and landing are atomic and cannot skip a bank or a blocked beach',()=>{
  const {game,boat,send}=crossing()
  const board=ids=>({type:'board',ids,target:boat.id})
  assert.equal(command(game,0,board([3,7])),'beach')
  assert.equal(command(game,1,{type:'board',ids:[27],target:boat.id}),'target')
  assert.deepEqual(boat.passengers,[])
  const units=game.entities.filter(e=>[3,4,5,6,7].includes(e.id))
  units.forEach((unit,i)=>Object.assign(unit,{x:boat.x+i*.85,z:5}))
  assert.equal(command(game,0,board([3,4,5,6,7])),'hold')
  send(board([3,4,5,7]))
  assert.equal(command(game,0,board([6])),'hold')
  const land={type:'disembark',ids:[boat.id],x:boat.x,z:5}
  for(const z of [-4,0,99,NaN])assert.equal(command(game,0,{...land,z}),'beach')
  // Only the centre lies inside the transfer radius at the outer limit.
  assert.equal(command(game,0,{...land,z:boat.z+6}),'beach')
  assert.equal(boat.passengers.length,4)
  const next=catalogue('EE').successor.get(units.at(-1).unit)
  assert(next)
  completeUpgrade(game,0,next.id)
  assert.equal(boat.passengers.at(-1).unit,next.id)
  send(land)
  const landed=game.entities.slice(-4)
  assert.equal(new Set(landed.map(e=>e.id)).size,4)
  for(const a of landed)for(const b of landed)if(a!==b)assert(Math.hypot(a.x-b.x,a.z-b.z)>=.7)
})

test('a loaded last vessel sustains its side until sunk, with no passenger resurrection',()=>{
  const {game,boat,send}=crossing()
  send({type:'board',ids:[3],target:boat.id})
  game.entities=game.entities.filter(e=>e.owner!==0||e===boat)
  assert(contenders(game).has(0))
  step(game)
  assert.equal(game.winner,null)
  const cannon=game.entities.find(e=>e.owner===1&&e.type==='soldier')
  equip(cannon,catalogue('EE').byId.get('hand-cannon'))
  Object.assign(cannon,{x:boat.x,z:-5})
  assert.equal(command(game,1,{type:'attack',ids:[cannon.id],target:boat.id}),null)
  const hits=[]
  for(let i=0;i<60&&boat.hp;i++){
    const hp=boat.hp
    step(game)
    if(boat.hp!==hp)hits.push(boat.hp)
  }
  assert.deepEqual(hits,[175,110,45,0])
  assert.equal(game.winner,1)
  assert.equal(population(game,0).active,0)
  assert(!game.entities.some(e=>e.id===3||e.id===boat.id))
})

test('older rooms keep fishing only and malformed saved holds fail validation',()=>{
  const {game,boat,dock,send,data}=crossing()
  send({type:'board',ids:[3],target:boat.id})
  for(const change of [{owner:1},{id:dock.id},{id:0},{hp:0},{type:'boat'},{order:{type:'move'}},{passengers:[]}]){
    const bad=structuredClone(data)
    Object.assign(bad.game.entities.find(e=>e.id===boat.id).passengers[0],change)
    assert.throws(()=>checkSave(bad),IncompatibleSave)
  }
  delete game.transport
  delete data.replay.initial.game.transport
  assert.throws(()=>checkSave(data),IncompatibleSave)
  assert.equal(command(game,0,{type:'train',kind:'transport',ids:[dock.id]}),'invalid')
})

test('generated coast keeps the original unrounded landing point and rejects open water',()=>{
  const game=createGame(2,{profile:'AoC',mapType:'generated',terrainKind:1,mapSize:2,seed:42})
  assert.equal(command(game,0,{type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78}),null)
  const dock=game.entities.at(-1)
  for(let i=0;i<200;i++)step(game)
  assert.equal(command(game,0,{type:'train',kind:'transport',ids:[dock.id]}),null)
  for(let i=0;i<60;i++)step(game)
  const ship=game.entities.at(-1)
  const worker=game.entities.find(e=>e.id===3)
  const {x,z}=worker
  assert.equal(command(game,0,{type:'board',ids:[worker.id],target:ship.id}),null)
  const land={type:'disembark',ids:[ship.id]}
  assert.equal(command(game,0,{...land,x:ship.x,z:ship.z}),'beach')
  assert.equal(command(game,0,{...land,x,z}),null)
  assert.deepEqual([worker.x,worker.z],[x,z])
})
