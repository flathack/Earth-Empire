import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,room} from './helpers/lobby.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {createGame,step,command} from '../src/sim.js'
import {advancement} from '../web/epochs.js'
import {moraleZones} from '../web/morale.js'

test('room constraints reject unsupported or misplaced settings before reservation',async t=>{
  const server=await setup(t)
  const client=await server.connect()
  for(const settings of [{speed:2},{speed:0.5},{speed:1.5},{speed:'1'},{speed:null},
    {lockTeams:true},{lockObservers:true},{difficulty:'easy'},{startEpoch:2**32+1},
    {endEpoch:2**32+3},{solo:true},{worldLimit:0},{unknown:true}]){
    await client.reject({type:'join',room,settings})
  }
  for(const settings of [{lockTeams:'true'},{lockObservers:1},{speed:2}]){
    await client.reject({type:'join',room,lobby:true,settings})
  }
  await client.reject({type:'join',room,solo:true,settings:{lockObservers:true}})
  await assert.rejects(server.snapshot(),{code:'ENOENT'})
  assert.equal((await client.join()).player,0)
})

test('observer and team locks survive restarts and also bind the host',async t=>{
  const server=await setup(t)
  const host=await server.connect(),guest=await server.connect()
  const settings={lockTeams:true,lockObservers:true,difficulty:'hard',moraleMode:'tournament'}
  const {token}=await host.join({lobby:true,count:3,settings})
  await guest.reject({type:'join',room,observe:true})
  await guest.join()
  await guest.reject({type:'observe',observe:true})
  await guest.reject({type:'team',team:0})
  host.send({type:'slot',seat:2,role:'computer'})
  await host.state(s=>s.lobby.roles[2]==='computer')
  await host.reject({type:'team',seat:2,team:0})
  await server.stop()
  const save=JSON.parse(await server.snapshot())
  checkSave(save)
  save.lobby[1]=0
  assert.throws(()=>checkSave(save),IncompatibleSave)
  await server.start()
  const back=await server.connect()
  await back.join({token,settings:{lockTeams:false,lockObservers:false}})
  const state=await back.state()
  assert.equal(state.game.settings.lockTeams,true)
  assert.equal(state.game.settings.lockObservers,true)
  assert.deepEqual(state.lobby.teams,[0,1,2])
  await back.reject({type:'team',team:1})
})

for(const speed of [0.5,1,2])test('solo speed '+speed+' preserves whole ticks, save and replay settings',async t=>{
  t.mock.timers.enable({apis:['setInterval']})
  const server=await setup(t)
  const host=await server.connect()
  await host.join({solo:true,settings:{speed,difficulty:'medium',worldLimit:400,stock:'deathmatch'}})
  await host.state()
  t.mock.timers.tick(1000)
  await server.stop()
  const saved=JSON.parse(await server.snapshot())
  checkSave(saved)
  assert.equal(saved.game.tick,10*speed)
  assert.equal(saved.game.settings.speed,speed)
  assert.deepEqual(saved.game.settings,saved.replay.initial.game.settings)
  saved.game.settings.speed=3
  assert.throws(()=>checkSave(saved),IncompatibleSave)
})

for(const profile of ['EE','AoC'])for(const moraleMode of ['standard','tournament']){
  test(profile+' '+moraleMode+' measured Copper Age starting rules',()=>{
    const game=createGame(2,{profile,moraleMode})
    const player=game.players[0]
    const owned=type=>game.entities.find(e=>e.type===type&&e.owner===0)
    const tree=game.entities.find(e=>e.type==='tree')
    const wood=player.wood
    assert.equal(command(game,0,{type:'gather',ids:[owned('villager').id],target:tree.id}),null)
    for(let i=0;i<600;i++)step(game)
    assert.equal(player.wood-wood,100)
    assert.deepEqual(advancement(player,game.settings).price,{food:1000,gold:500,iron:500})
    assert.equal(owned('town').maxHp,4000)
    assert.equal(owned('barracks').maxHp,1500)
    const limits=moraleZones([owned('town'),{...owned('town'),type:'capital'}],moraleMode)
    assert.deepEqual(limits.map(z=>z.limit),moraleMode==='standard'?[4,6]:[2,4])
  })
}
