import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {botCommands} from '../src/bot.js'
import {playerView,updateVision} from '../src/visibility.js'
import {checkSite} from '../web/construction.js'
import {marchSlots} from '../web/march.js'

function field(game=createGame(2,{mapType:'plains',seed:42})){
  const workers=game.entities.filter(e=>e.owner===0&&e.type==='villager').slice(0,2)
  const towns=game.entities.filter(e=>e.type==='town')
  game.entities=[...towns,...workers]
  towns.forEach((town,i)=>Object.assign(town,{x:-30,z:i?30:-30}))
  workers.forEach((worker,i)=>Object.assign(worker,{x:29+2*i,z:-11}))
  game.players[0].wood=400
  game.players[0].stone=100
  return {game,towns,workers,ids:workers.map(w=>w.id)}
}

test('plains formations cross anywhere without bridge lanes or forced bank offsets',()=>{
  const {game,workers,ids}=field()
  assert.equal(command(game,0,{type:'move',ids,x:30,z:11}),null)
  assert.ok(workers.every(w=>!w.order.lane))
  for(let i=0;i<120;i++){
    step(game)
    assert.ok(workers.every(w=>Math.abs(w.x-30)<2))
  }
  assert.ok(workers.every(w=>!w.order&&w.z>10))
  const slots=marchSlots(workers,30,0,Math.PI/2,false,game.settings)
  assert.equal(command(game,0,{type:'move',ids,x:30,z:0,heading:Math.PI/2}),null)
  for(const [i,w] of workers.entries()){
    assert.equal(w.order.x,slots[i].x)
    assert.equal(w.order.z,slots[i].z)
    assert.ok(w.order.x>28&&Math.abs(w.order.z)<2)
  }
  assert.equal(command(game,0,{type:'move',ids,x:51,z:0}),'position')
})

function blockedPath(z){
  const {game,workers,ids}=z===0?field():field(createGame(2))
  workers[1].z=z-11
  const cmd={type:'build',kind:'house',ids:[ids[0]],x:27,z}
  Object.assign(workers[0],{x:27,z})
  if(z===0)assert.equal(checkSite(game.entities,0,'house',cmd).error,'position')
  assert.ok(!checkSite(game.entities,0,'house',cmd,game.settings).error)
  assert.equal(command(game,0,cmd),null)
  for(let i=0;i<120;i++)step(game)
  const house=game.entities.find(e=>e.type==='house')
  assert.equal(house.hp,house.maxHp)
  assert.ok(!house.buildLeft)
  assert.equal(workers[0].z,z)
  // The first waypoint around the house coincides with the builder's exit.
  assert.equal(command(game,0,{type:'move',ids:[ids[1]],x:25,z:z+11}),null)
  return {game,workers,house}
}

for(const [map,z] of [['plains',0],['river',20]])test(map+' routes around an idle builder blocking a house waypoint',()=>{
  const {game,workers,house}=blockedPath(z)
  const builder={x:workers[0].x,z:workers[0].z}
  let restored
  for(let i=0;i<150;i++){
    step(game)
    if(restored)step(restored)
    else if(workers[1].order?.detour?.length)restored=JSON.parse(JSON.stringify(game))
    assert.equal(workers[0].x,builder.x)
    assert.equal(workers[0].z,builder.z)
    assert.ok(Math.hypot(workers[1].x-builder.x,workers[1].z-builder.z)>=.7)
    assert.ok(Math.hypot(workers[1].x-house.x,workers[1].z-house.z)>=2)
  }
  assert.ok(workers[1].z>z+10)
  assert.equal(workers[1].order,null)
  assert.deepEqual(restored,game)
})

test('movement 4 keeps the original river route for saved games',()=>{
  const {game,workers}=blockedPath(20)
  game.movement=4
  for(let i=0;i<150;i++)step(game)
  assert.ok(Math.abs(workers[1].x-29.011188425154455)<1e-9)
  assert.ok(Math.abs(workers[1].z-19.230946227457896)<1e-9)
  assert.equal(workers[1].order.blocked,1)
})

test('computer can place barracks on the plains midline using its own view',()=>{
  const {game,towns,workers}=field()
  Object.assign(towns[0],{x:27,z:8})
  workers.forEach((w,i)=>Object.assign(w,{x:26+i,z:4}))
  game.entities.push({id:game.nextId++,type:'berries',x:35,z:8,hp:600,owner:-1})
  const view=playerView(game,0,updateVision(game)[0])
  const cmd=botCommands(view,0).find(c=>c.kind==='barracks')
  assert.equal(cmd.z,0)
  assert.equal(command(game,0,cmd),null)
})
