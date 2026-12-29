import {test} from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {formations,layout} from '../web/formations.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'

function field(n=13){
  const game=createGame(1)
  const group=game.entities=Array.from({length:n},(_,i)=>({
    id:game.nextId++,type:i%2?'soldier':'villager',owner:0,x:-30+2*(i%4),z:20+2*Math.floor(i/4),
    hp:65,maxHp:65,cooldown:0,order:null
  }))
  const ids=group.map(e=>e.id).reverse()
  const data={game,replay:recordFrom(game,updateVision(game))}
  function send(type,extra={}){
    const cmd={type,ids,...extra}
    const result=command(game,0,cmd)
    if(!result)recordOrder(data,0,data.replay.orders.length,cmd)
    return result
  }
  function finish(){
    for(let i=0;i<500&&group.some(e=>e.order);i++)step(game)
    assert.ok(group.every(e=>!e.order))
    assert.equal(checksum(replay(JSON.parse(JSON.stringify(data.replay)),game.tick)),checksum(game))
  }
  return {game,group,send,finish}
}

for(const kind of formations)test(kind+' takes effect on the next move and keeps the selected facing through replay',()=>{
  const {group,send,finish}=field()
  assert.equal(send('formation',{kind}),null)
  assert.ok(group.every(e=>e.formation===kind&&!e.order))
  const heading=Math.PI/2
  assert.equal(send('move',{x:18,z:23,heading}),null)
  const slots=layout(group.length,18,23,kind,heading)
  finish()
  for(const [i,e] of group.entries()){
    assert.equal(e.facing,slots[i].facing)
    assert.ok(Math.hypot(e.x-slots[i].x,e.z-slots[i].z)<.011)
  }
})

test('queued targets retain their own formation, direction and order across the river',()=>{
  const {group,send,finish,game}=field(4)
  assert.equal(send('formation',{kind:'long'}),null)
  assert.equal(send('move',{x:-15,z:12,heading:0,append:true}),null)
  assert.equal(send('formation',{kind:'deep'}),null)
  assert.equal(send('move',{x:15,z:-24,heading:1,append:true}),null)
  assert.equal(send('move',{x:25,z:-25,heading:-1,append:true}),null)
  assert.ok(group.every(e=>e.order.facing===0&&e.order.waypoints[0].lane&&e.order.waypoints[1].facing===-1))
  for(let i=0;i<12;i++)step(game)
  finish()
  assert.ok(group.every(e=>e.z< -20&&e.x>20&&e.facing===-1))
})

test('invalid choices and oversized queues are rejected atomically, stop clears the route',()=>{
  const {group,send,game}=field(2)
  assert.equal(send('formation',{kind:'__proto__'}),'invalid')
  for(const heading of [NaN,Infinity,-5,null,'east'])assert.equal(send('move',{x:10,z:10,heading}),'invalid')
  for(let i=0;i<=32;i++)assert.equal(send('move',{x:i,z:10,append:true}),null)
  const before=checksum(game)
  assert.equal(send('move',{x:33,z:10,append:true}),'queue')
  assert.equal(checksum(game),before)
  assert.equal(send('move',{x:34,z:10}),null)
  assert.ok(group.every(e=>!e.order.waypoints))
  assert.equal(send('stop'),null)
  assert.ok(group.every(e=>!e.order))
})

test('public sighting gives final facing without disclosing enemy formation and queued route',()=>{
  const game=createGame(),unit=game.entities.find(e=>e.owner===1&&e.type==='soldier')
  Object.assign(unit,{x:-12,z:12,formation:'deep',facing:.42,order:{type:'move',waypoints:[{x:1,z:1}]}})
  const seen=playerView(game,0,updateVision(game)[0]).entities.find(e=>e.id===unit.id)
  assert.equal(seen.facing,.42)
  assert.equal(seen.order,undefined)
  assert.equal(seen.formation,undefined)
})

test('attack move engages a visible enemy, skips hidden plans and continues through its waypoints',()=>{
  const game=createGame()
  const actor=game.entities.find(e=>e.owner===0&&e.type==='soldier')
  const enemy=game.entities.find(e=>e.owner===1&&e.type==='villager')
  const site=game.entities.find(e=>e.owner===1&&e.type==='barracks')
  Object.assign(actor,{x:-20,z:25})
  Object.assign(enemy,{x:-19,z:25,hp:1})
  Object.assign(site,{x:-20,z:27.5,planned:true,hp:1,buildLeft:90})
  game.entities=[actor,enemy,site,game.entities.find(e=>e.owner===1&&e.type==='town')]
  const data={game,replay:recordFrom(game,updateVision(game))}
  for(const [i,x] of [-14,-8].entries()){
    const cmd={ids:[actor.id],type:'move',engage:true,x,z:25,append:!!i}
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,i,cmd)
  }
  step(game)
  assert.equal(enemy.hp,0)
  assert.equal(actor.x,-20)
  assert.equal(actor.order.target,enemy.id)
  for(let i=0;i<80;i++)step(game)
  assert.equal(site.hp,1)
  assert.equal(actor.order,null)
  assert.ok(Math.abs(actor.x+8)<.011)
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

test('stop leaves a targeted attack in progress and cancels attack move',()=>{
  const game=createGame()
  const actor=game.entities.find(e=>e.owner===0&&e.type==='soldier')
  const enemy=game.entities.find(e=>e.owner===1&&e.type==='villager')
  const send=cmd=>command(game,0,{ids:[actor.id],...cmd})
  assert.equal(send({type:'attack',target:enemy.id}),null)
  assert.equal(send({type:'stop'}),null)
  assert.equal(actor.order.type,'attack')
  assert.equal(send({type:'move',x:10,z:-10,engage:true}),null)
  assert.equal(send({type:'stop'}),null)
  assert.equal(actor.order,null)
})
