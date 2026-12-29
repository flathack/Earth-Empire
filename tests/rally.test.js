import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {canTarget,playerView,updateVision} from '../src/visibility.js'
import {recordFrom,recordOrder,replay} from '../src/replay.js'

test('town rally assigns gather orders on completion and replays identically',()=>{
  const game=createGame(),fog=updateVision(game),data={game,replay:recordFrom(game,fog)}
  const town=game.entities[0],source=game.entities.find(e=>e.type==='berries')
  for(const cmd of [{type:'train',kind:'villager'},{type:'rally',target:source.id}]){
    cmd.ids=[town.id]
    assert.ok(canTarget(game,fog[0],cmd))
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,null,cmd)
  }
  for(let i=0;i<56;i++)step(game)
  const recruit=game.entities.at(-1)
  assert.deepEqual(recruit.order,{type:'gather',target:source.id})
  assert.deepEqual(replay(data.replay,56),game)
  assert.equal(command(game,0,{type:'rally',kind:'clear',ids:[town.id]}),null)
  assert.ok(!town.rally)
  assert.equal(recruit.order.target,source.id)
  for(let i=0;i<500;i++)step(game)
  assert.ok(game.players[0].food>1150)
})

test('barracks rally validates land and does not expose orders to enemies',()=>{
  const game=createGame(),site=game.entities[1],ids=[site.id]
  assert.equal(command(game,0,{type:'rally',ids,x:23,z:0}),'position')
  assert.equal(command(game,0,{type:'rally',ids,x:-9,z:8}),null)
  const enemy=game.entities.find(e=>e.owner===1&&e.type==='villager')
  Object.assign(enemy,{x:site.x,z:site.z})
  const observed=playerView(game,1,updateVision(game)[1]).entities.find(e=>e.id===site.id)
  assert.ok(observed&&!observed.rally)
  assert.equal(command(game,0,{type:'train',kind:'soldier',ids}),null)
  const ticks=site.queue[0].left
  for(let i=0;i<ticks;i++)step(game)
  assert.deepEqual(game.entities.at(-1).order,{type:'move',x:-9,z:8})
})

test('hidden targets are rejected and exhaustion before graduation leaves the citizen idle',()=>{
  const game=createGame(),ids=[game.entities[0].id]
  const [near,far]=game.entities.filter(e=>e.type==='berries')
  assert.equal(canTarget(game,updateVision(game)[0],{type:'rally',target:far.id}),false)
  assert.equal(command(game,0,{type:'rally',ids,target:near.id}),null)
  assert.equal(command(game,0,{type:'train',ids,kind:'villager'}),null)
  near.hp=0
  for(let i=0;i<56;i++)step(game)
  assert.equal(game.entities.at(-1).order,null)
})
