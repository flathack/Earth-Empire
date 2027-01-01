import test from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './helpers/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {checksum,replay,recordFrom,recordOrder} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'

test('solo orders retain costs, worker travel and replay state',()=>{
  const game=createGame(),worker=game.entities[2]
  const data={game,replay:recordFrom(game,updateVision(game))}
  function issue(cmd){
    assert.ok(!command(game,0,cmd))
    recordOrder(data,0,data.replay.orders.length+1,cmd)
  }
  const before={...game.players[0]}
  issue({type:'cheat',kind:'FastBuild'})
  issue({type:'cheat',kind:'Resources'})
  for(const key of ['food','wood','iron','stone','gold'])assert.equal(game.players[0][key],before[key]+5000)
  issue({type:'build',ids:[worker.id],x:20,z:12.5})
  const site=game.entities.at(-1)
  step(game)
  assert.ok(site.planned)
  for(let i=0;i<500&&site.planned;i++)step(game)
  assert.equal(site.buildLeft,0)
  assert.ok(game.players[0].wood<before.wood+5000)
  issue({type:'cheat',kind:'FastBuild'})
  step(game)
  assert.equal(game.players[0].fastBuild,false)
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

test('multiplayer rejects direct cheat commands',async t=>{
  const server=await setup(t),client=await server.connect()
  await client.join()
  await client.state()
  let seq=0
  for(const kind of ['FastBuild','Resources'])
    await client.reject({type:'command',seq:++seq,cmd:{type:'cheat',kind}})
  await client.close()
})
