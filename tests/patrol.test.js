import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,step} from '../src/sim.js'
import {recordFrom,recordOrder,checkpoint,replay} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'

function field(seats=1){
  const game=createGame(seats,{mapType:'plains',seed:42})
  game.entities=[]
  const add=(x,z,type='villager',owner=0)=>{
    const e={id:game.nextId++,type,owner,x,z,order:null,hp:100,maxHp:100,cooldown:0}
    if(type==='soldier')e.unit='maceman'
    if(type==='house')e.queue=[]
    game.entities.push(e)
    return e
  }
  return {game,add}
}
const run=(game,count)=>{for(let i=0;i<count;i++)step(game)}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('patrol reverses at assigned slots, survives a replay and yields to an appended order',()=>{
  const {game,add}=field()
  const units=[add(-8,0),add(-8,2,'soldier')]
  const ids=units.map(e=>e.id).reverse()
  const fog=updateVision(game)
  const data={game,fog,replay:recordFrom(game,fog)}
  function send(cmd){
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,data.replay.orders.length+1,cmd)
  }
  send({type:'formation',ids,kind:'long'})
  send({type:'patrol',ids,x:8,z:1})
  const slots=units.map(e=>structuredClone(e.order))
  send({type:'formation',ids,kind:'circle'})
  assert.deepEqual(units.map(e=>e.order),slots)
  const reversed=new Set(),again=new Set()
  for(let i=0;i<140;i++){
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
    for(const e of units){
      if(e.order.x===-8)reversed.add(e.id)
      else if(reversed.has(e.id))again.add(e.id)
    }
  }
  assert.equal(again.size,2)
  assert.deepEqual(replay(data.replay,game.tick),game)
  send({type:'move',ids,x:20,z:10,append:true})
  run(game,200)
  assert.ok(units.every(e=>!e.order&&dist(e,{x:20,z:10})<2))
  assert.deepEqual(replay(data.replay,game.tick),game)
})

test('guard returns to its post after losing contact, stops on command and ignores allies',()=>{
  const {game,add}=field(3)
  game.teams=[0,1,0]
  const guard=add(0,0,'soldier'),enemy=add(8,0,'villager',1)
  add(-2,0,'villager',2)
  const ids=[guard.id]
  assert.equal(command(game,0,{type:'guard',ids}),null)
  run(game,10)
  assert.equal(guard.order.target,enemy.id)
  assert.ok(guard.x>4)
  const copy=JSON.parse(JSON.stringify(game))
  run(copy,14)
  run(game,14)
  assert.deepEqual(copy,game)
  assert.ok(enemy.hp<100)
  enemy.x=12.1
  step(game)
  assert.equal(guard.order.target,undefined)
  run(game,25)
  assert.ok(Math.abs(guard.x)<.011)
  assert.ok(guard.order.guard)
  assert.equal(command(game,0,{type:'stop',ids}),null)
  enemy.x=4
  step(game)
  assert.equal(guard.order,null)
})

test('guard returns after a kill and no hidden target remains in the packet',()=>{
  const {game,add}=field(2)
  const guard=add(0,0,'soldier'),enemy=add(6,0,'villager',1)
  add(35,0,'villager',1)
  enemy.hp=1
  assert.equal(command(game,0,{type:'guard',ids:[guard.id]}),null)
  run(game,40)
  assert.equal(enemy.hp,0)
  assert.ok(guard.order.guard&&Math.abs(guard.x)<.011)
  const view=playerView(game,0,updateVision(game)[0])
  assert.deepEqual(view.entities,[guard])
  assert.equal(guard.order.target,undefined)
})

test('guard and patrol cannot change version 6 saves, foreign units or invalid destinations',()=>{
  const {game,add}=field(2)
  const unit=add(0,0),other=add(20,0,'soldier',1)
  for(const type of ['guard','patrol']){
    game.movement=6
    assert.equal(command(game,0,{type,ids:[unit.id],x:20,z:1}),'invalid')
    game.movement=7
    assert.equal(command(game,0,{type,ids:[unit.id,other.id],x:20,z:1}),'ownership')
  }
  assert.equal(command(game,0,{type:'patrol',ids:[unit.id],x:51,z:0}),'position')
  assert.equal(unit.order,null)
})

for(const obstacle of ['gate','occupied','destroyed'])test('mixed speeds at '+obstacle+' keep clearance and repeat after reload',()=>{
  const {game,add}=field()
  const workers=[add(-12,-1),add(-12,1,'soldier')]
  const houses=[add(0,-3,'house'),add(0,3,'house')]
  if(obstacle==='destroyed')houses.push(add(0,0,'house'))
  const ids=workers.map(e=>e.id)
  assert.equal(command(game,0,{type:'move',ids,x:12,z:0}),null)
  const slot=workers[0].order
  const blocker=obstacle==='occupied'?add(slot.x,slot.z):null
  run(game,10)
  const through=new Set()
  const restored=JSON.parse(JSON.stringify(game))
  for(let i=0;i<145;i++){
    if(i===5&&obstacle==='destroyed'){
      houses[2].hp=0
      restored.entities.find(e=>e.id===houses[2].id).hp=0
    }
    step(game)
    step(restored)
    assert.ok(dist(...workers)>=.7-1e-8)
    for(const unit of workers){
      if(Math.abs(unit.x)<.3&&Math.abs(unit.z)<1.1)through.add(unit.id)
      for(const house of houses)if(house.hp)assert.ok(dist(unit,house)>=2-1e-8)
      if(blocker)assert.ok(dist(unit,blocker)>=.7-1e-8)
    }
  }
  if(obstacle==='gate')assert.equal(through.size,2)
  assert.ok(workers.every(w=>!w.order&&w.x>10))
  assert.deepEqual(restored,game)
})

test('a generated map accepts a patrol outside the old 100 metre square',()=>{
  const game=createGame(2,{mapType:'generated',terrainKind:3,mapSize:5,seed:42})
  const scout=game.entities.find(e=>e.type==='villager'&&e.owner===0)
  const foe=game.entities.find(e=>e.type==='villager'&&e.owner===1)
  game.entities=[scout,foe]
  Object.assign(scout,{x:65,z:0})
  Object.assign(foe,{x:-65,z:0})
  assert.equal(command(game,0,{type:'patrol',ids:[scout.id],x:85,z:0}),null)
  run(game,65)
  assert.equal(scout.order.x,65)
  assert.ok(scout.x>80)
  run(game,60)
  assert.equal(scout.order.x,85)
  assert.ok(scout.x<70)
})

test('a guard can strike after approaching on a diagonal at the reach boundary',()=>{
  const {game,add}=field(2)
  const soldier=add(0,0,'soldier'),enemy=add(6,7,'villager',1)
  assert.equal(command(game,0,{type:'guard',ids:[soldier.id]}),null)
  run(game,40)
  assert.ok(enemy.hp<100)
})
