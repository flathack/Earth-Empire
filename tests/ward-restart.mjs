import test from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './helpers/lobby.js'
import {checksum,replay} from '../src/replay.js'
import {checkSave} from '../src/saves.js'

for(const profile of ['EE','AoC'])for(const [building,kind,price,threshold,startEpoch=4] of [
  ['town','fortification1',{stone:50},75],
  ['university','philosophy',{wood:125,iron:25},70],
  ['university','cofferdam',{wood:100,gold:50},40,5],
  ['university','dryDock',{wood:100,gold:75},40,8],
  ['university','divingGear',{wood:250,iron:100},40,11],
  ['hospital','healing1',{food:150,gold:50},50],
  ['temple','prophetSpeed2',{food:150},25],
  ...(profile==='AoC'?[
    ['temple','priestHp5',{gold:125},25,15],
    ['temple','prophetHp4',{gold:100},25,15],
    ['hospital','spaceDockRepair',{gold:250,iron:250},40,15],
  ]:[]),
])test(profile+' '+kind+' research survives a server restart',async t=>{
  const server=await setup(t)
  const client=await server.connect()
  const {token,player}=await client.join({settings:{profile,startEpoch,stock:'deathmatch'}})
  const wait=async(client,check)=>{
    for(let i=0;i<350;i++){
      const {game}=await client.state()
      if(check(game))return game
    }
    assert.fail('No matching state within 350 broadcasts')
  }
  const first=(await client.state()).game
  const site=g=>g.entities.find(e=>e.type===building&&e.owner===player)
  const worker=first.entities.find(e=>e.type==='villager'&&e.owner===player)
  let built=first
  if(building!=='town'){
    client.send({type:'command',seq:1,cmd:{type:'build',ids:[worker.id],kind:building,x:-10.125,z:8.25}})
    built=await wait(client,g=>site(g)?.buildLeft===0)
    assert.equal(site(built).x,-10.125)
  }
  const before=built.players[player]
  client.send({type:'command',seq:2,cmd:{type:'research',ids:[site(built).id],kind}})
  await wait(client,g=>site(g).queue[0]?.left<threshold)
  await client.close()
  await server.stop()
  const saved=JSON.parse(await server.snapshot())
  checkSave(saved)
  const remaining=site(saved.game).queue[0].left
  assert.ok(remaining>0&&remaining<threshold)
  await server.start()
  const back=await server.connect()
  const welcome=await back.join({token})
  assert.equal(welcome.player,player)
  const resumed=(await back.state()).game
  assert.equal(site(resumed).queue[0].left,remaining)
  const end=await wait(back,g=>g.players[player].tech.includes(kind))
  assert.equal(end.tick-resumed.tick,remaining)
  for(const [key,cost] of Object.entries(price))assert.equal(end.players[player][key],before[key]-cost)
  await back.close()
  await server.stop()
  const final=JSON.parse(await server.snapshot())
  checkSave(final)
  assert.equal(checksum(replay(final.replay,final.game.tick)),checksum(final.game))
})
