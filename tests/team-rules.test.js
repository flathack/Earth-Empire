import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {playerView,updateVision,canTarget} from '../src/visibility.js'
import {botCommands} from '../src/bot.js'
import {checkpoint,checksum,recordFrom,recordOrder,replay} from '../src/replay.js'

const gameWithTeams=teams=>({...createGame(teams.length),teams})
const find=(game,owner,type)=>game.entities.find(e=>e.owner===owner&&e.type===type)
const resign={type:'resign'}

test('allies share line of sight without sharing cargo, orders, production or stocks',()=>{
  const game=gameWithTeams([0,0,1])
  const worker=find(game,1,'villager'),town=find(game,1,'town')
  Object.assign(worker,{load:8,resource:'food',order:{type:'move',x:10,z:30}})
  town.queue.push({kind:'villager',left:5,total:56})
  const fog=updateVision(game)
  const view=playerView(game,0,fog[0])
  assert.deepEqual(view.teams,[0,0,1])
  assert.deepEqual(view.players,[game.players[0],null,null])
  assert.equal(view.vision,fog[1].vision)
  assert.ok(!view.entities.some(e=>e.owner===2))
  const ally=view.entities.find(e=>e.id===worker.id)
  assert.ok(ally)
  for(const key of ['load','resource','order'])assert.ok(!(key in ally))
  assert.equal(view.entities.find(e=>e.id===town.id).queue,undefined)
  assert.equal(command(game,0,{type:'move',ids:[worker.id],x:10,z:10}),'ownership')
  assert.ok(!botCommands(view,0).some(cmd=>cmd.type==='attack'))
})

test('an allied scout reveals enemy contacts, then pursuit ends when team sight is lost',()=>{
  const game=gameWithTeams([0,0,1])
  const soldier=find(game,0,'soldier'),scout=find(game,1,'villager')
  const enemy=find(game,2,'soldier'),town=find(game,2,'town')
  const order={type:'attack',ids:[soldier.id],target:enemy.id}
  let fog=updateVision(game)
  assert.ok(!canTarget(game,fog[0],order))
  const {x,z}=scout
  Object.assign(scout,{x:enemy.x+1,z:enemy.z})
  fog=updateVision(game,fog)
  assert.ok(canTarget(game,fog[0],order))
  assert.equal(command(game,0,order),null)
  fog=updateVision(game,fog)
  assert.equal(soldier.order.target,enemy.id)
  const spottedHP=town.hp
  Object.assign(scout,{x,z})
  town.hp-=10
  fog=updateVision(game,fog)
  assert.ok(!canTarget(game,fog[0],order))
  assert.equal(soldier.order,null)
  const view=playerView(game,0,fog[0])
  assert.ok(!view.entities.some(e=>e.id===enemy.id))
  const memory=view.entities.find(e=>e.id===town.id)
  assert.ok(memory.remembered)
  assert.equal(memory.hp,spottedHP)
})

test('resigned observer sees live map without private fields or sharing spectator sight',()=>{
  const game=gameWithTeams([0,0,1])
  const enemy=find(game,2,'villager'),town=find(game,2,'town')
  const fog=updateVision(game)
  assert.equal(command(game,0,resign),null)
  step(game)
  assert.equal(game.winner,null)
  Object.assign(enemy,{load:3,resource:'wood',order:{type:'move',x:17,z:24}})
  town.queue.push({kind:'villager',left:5,total:56})
  const next=updateVision(game,fog)
  const before=structuredClone(next)
  const observer=playerView(game,0,next[0])
  assert.equal(observer.vision,'2'.repeat(10000))
  assert.deepEqual(observer.players,[game.players[0],null,null])
  assert.deepEqual(observer.entities.map(e=>e.id),game.entities.map(e=>e.id))
  const worker=observer.entities.find(e=>e.id===enemy.id)
  for(const key of ['load','resource','order'])assert.ok(!(key in worker))
  assert.equal(observer.entities.find(e=>e.id===town.id).queue,undefined)
  assert.deepEqual(next,before)
  assert.ok(next[0].vision.includes('0'))
  const ally=playerView(game,1,next[1])
  assert.ok(!ally.entities.some(e=>e.owner===2))
  assert.ok(ally.vision.includes('0'))
})

test('attack-move skips nearer allies, including after reload, and bot focuses the opponent',()=>{
  const game=gameWithTeams([2,2,0])
  const unit=find(game,0,'soldier'),ally=find(game,1,'soldier'),enemy=find(game,2,'villager')
  Object.assign(ally,{x:unit.x+.8,z:unit.z})
  Object.assign(enemy,{x:unit.x,z:unit.z+1})
  const hp=ally.hp
  assert.equal(command(game,0,{type:'attack',ids:[unit.id],target:ally.id}),'target')
  assert.equal(command(game,0,{type:'attack',ids:[unit.id],target:find(game,1,'town').id}),'target')
  const view=playerView(game,0,updateVision(game)[0])
  assert.equal(botCommands(view,0).find(cmd=>cmd.type==='attack').target,enemy.id)
  assert.equal(command(game,0,{type:'move',engage:true,ids:[unit.id],x:0,z:16}),null)
  const restored=JSON.parse(JSON.stringify(game))
  step(game)
  step(restored)
  assert.equal(unit.order.target,enemy.id)
  assert.ok(enemy.hp<enemy.maxHp)
  assert.equal(ally.hp,hp)
  assert.equal(ally.order,null)
  assert.deepEqual(game,restored)
  unit.order={type:'attack',target:ally.id}
  unit.cooldown=0
  step(game)
  assert.equal(unit.order,null)
  assert.equal(ally.hp,hp)
})

test('team conquest freezes victory at the lowest surviving seat, independent of entity order',()=>{
  const game=gameWithTeams([3,1,1,3])
  game.entities=game.entities.filter(e=>e.owner!==0&&e.owner!==3).reverse()
  step(game)
  assert.equal(game.winner,1)
  step(game)
  assert.equal(game.tick,1)
  assert.equal(command(game,2,resign),'finished')
})

test('resigning cannot target another player, finish production, or remove the last opponent',()=>{
  const game=createGame(),town=find(game,0,'town'),nextId=game.nextId
  assert.ok(!('teams' in playerView(game,0,updateVision(game)[0])))
  assert.equal(command(game,0,{type:'train',kind:'villager',ids:[town.id]}),null)
  town.queue[0].left=1
  assert.equal(command(game,-1,resign),'invalid')
  assert.equal(command(game,0,{...resign,ids:[find(game,1,'town').id],owner:1}),null)
  assert.equal(command(game,0,resign),'finished')
  assert.equal(command(game,0,{type:'train',kind:'villager',ids:[town.id]}),'finished')
  assert.equal(command(game,1,resign),'finished')
  assert.equal(game.winner,null)
  const restored=JSON.parse(JSON.stringify(game))
  step(game)
  step(restored)
  assert.deepEqual(restored,game)
  assert.equal(game.nextId,nextId)
  assert.equal(game.winner,1)
  assert.equal(game.players[0].resigned,true)
  assert.ok(!game.players[1].resigned)
  assert.ok(!game.entities.some(e=>e.owner===0))
  assert.ok(game.entities.some(e=>e.owner===1))
  assert.ok(!updateVision(game)[0].vision.includes('2'))
})

test('individual withdrawals preserve the remaining team and replay through the final checksum',()=>{
  const game=gameWithTeams([1,0,1,0,1,0,1,0])
  const data={game,fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  function leave(player){
    assert.equal(command(game,player,resign),null)
    recordOrder(data,player,1,resign)
  }
  function tick(){
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
  }
  leave(0)
  leave(1)
  tick()
  assert.equal(game.winner,null)
  assert.ok(!game.entities.some(e=>e.owner===0||e.owner===1))
  assert.ok(game.entities.some(e=>e.owner===2))
  while(game.tick<100)tick()
  for(const i of [3,5,7])leave(i)
  assert.equal(command(game,4,resign),'finished')
  tick()
  assert.equal(game.winner,2)
  assert.deepEqual(data.replay.checks.map(c=>c.tick),[100,101])
  assert.equal(checksum(replay(JSON.parse(JSON.stringify(data.replay)),101)),checksum(game))
})
