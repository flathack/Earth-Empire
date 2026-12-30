import test from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './helpers/lobby.js'
import {checksum,replay} from '../src/replay.js'
import {checkSave} from '../src/saves.js'

for(const [profile,startEpoch,kind,price] of [
  ['EE',7,'basilisk',{wood:170,iron:170}],
  ['AoC',15,'hercules',{wood:70,gold:55}]
])test(profile+' workshop completes paid '+kind+' order across host restart',async t=>{
  const server=await setup(t),client=await server.connect()
  const {token,player}=await client.join({settings:{profile,startEpoch,stock:'deathmatch'}})
  const site=g=>g.entities.find(e=>e.type==='siege'&&e.owner===player)
  async function wait(c,accept){
    for(let i=0;i<280;i++){
      const {game}=await c.state()
      if(accept(game))return game
    }
    assert.fail('Workshop state did not arrive')
  }
  const first=(await client.state()).game
  const ids=first.entities.filter(e=>e.type==='villager'&&e.owner===player).map(e=>e.id)
  client.send({type:'command',seq:1,cmd:{type:'build',ids,kind:'siege',x:-19.79166,z:7.61284}})
  const built=await wait(client,g=>site(g)?.buildLeft===0)
  assert.equal(site(built).x,-19.79166)
  client.send({type:'command',seq:2,cmd:{type:'train',ids:[site(built).id],kind}})
  await wait(client,g=>site(g)?.queue[0]?.left<58)
  await client.close()
  await server.stop()
  const saved=JSON.parse(await server.snapshot())
  checkSave(saved)
  assert.equal(saved.format.components.siege,4)
  const {left,paid}=site(saved.game).queue[0]
  assert.deepEqual(paid,price)
  assert.ok(left>0&&left<58)
  await server.start()
  const back=await server.connect()
  assert.equal((await back.join({token})).player,player)
  const resumed=(await back.state()).game
  assert.equal(site(resumed).queue[0].left,left)
  const end=await wait(back,g=>g.entities.some(e=>e.unit===kind&&e.owner===player))
  assert.equal(end.tick-resumed.tick,left)
  for(const [key,cost] of Object.entries(price))assert.equal(end.players[player][key],built.players[player][key]-cost)
  await back.close()
  await server.stop()
  const final=JSON.parse(await server.snapshot())
  checkSave(final)
  assert.equal(checksum(replay(final.replay,final.game.tick)),checksum(final.game))
})
