import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step,withRoles,hostile} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {initialStances} from '../web/diplomacy.js'
import {checksum,replay} from '../src/replay.js'
import {checkSave} from '../src/saves.js'
import {setup} from './helpers/lobby.js'

const stance=(mask,gifts=[])=>({type:'diplomacy',version:1,mask,gifts})
function match(profile){
  const game=withRoles({...createGame(3,{profile}),teams:[0,0,2]},['human','human','human'])
  return {...game,diplomacy:1,stances:initialStances(game.teams)}
}

for(const profile of ['EE','AoC']){
  test(profile+' unilateral break blocks retaliation and shared vision, mutual peace cancels pursuit',()=>{
    const game=match(profile)
    const soldier=i=>game.entities.find(e=>e.type==='soldier'&&e.owner===i)
    const attack=(a,b)=>command(game,a,{type:'attack',ids:[soldier(a).id],target:soldier(b).id})
    const visible=()=>playerView(game,0,updateVision(game)[0]).entities.some(e=>e.id===soldier(1).id)
    assert.ok(visible())
    assert.equal(command(game,0,stance(0)),null)
    assert.ok(!visible())
    assert.ok(hostile(game,0,1))
    assert.ok(!hostile(game,1,0))
    assert.equal(attack(1,0),'target')
    assert.equal(attack(0,1),null)
    assert.equal(command(game,0,stance(2)),null)
    step(game)
    assert.notEqual(soldier(0).order?.type,'attack')
    assert.ok(visible())
  })
  test(profile+' invalid diplomacy cannot transfer resources or change either row',()=>{
    const game=match(profile)
    const gifts=[{to:1,food:100}]
    for(const cmd of [stance(0,[{to:1,food:100000}]),stance(1,gifts),stance(0x100000000,gifts),
      stance(-1),stance(0.1),stance('0'),{...stance(0),version:2},{...stance(0),owner:1}]){
      const hash=checksum(game)
      assert.ok(command(game,0,cmd))
      assert.equal(checksum(game),hash)
    }
    game.settings.lockTeams=true
    const hash=checksum(game)
    assert.equal(command(game,0,stance(0,gifts)),'diplomacy')
    assert.equal(checksum(game),hash)
    delete game.diplomacy
    delete game.stances
    assert.equal(command(game,0,stance(0)),'diplomacy')
  })
}

test('directed peace, payment, reload and unanimous victory reproduce through the server',async t=>{
  const host=await setup(t)
  const a=await host.connect(),b=await host.connect()
  const {token}=await a.join({count:2,lobby:true})
  const second=await b.join()
  await a.state(s=>s.online.length===2)
  a.send({type:'ready',ready:true})
  b.send({type:'ready',ready:true})
  await a.state(s=>s.lobby?.ready.every(Boolean))
  a.send({type:'start'})
  const start=await a.state(s=>s.game.tick>0)
  a.send({type:'command',seq:1,cmd:stance(2,[{to:1,wood:100}])})
  const sent=await b.state(s=>s.game.stances?.[0]===2)
  assert.equal(sent.game.players[1].wood,start.game.players[0].wood+100)
  assert.equal(sent.game.winner,null)
  await host.stop()
  const save=JSON.parse(await host.snapshot())
  checkSave(save)
  assert.equal(save.format.components.diplomacy,1)
  assert.equal(checksum(replay(save.replay,save.game.tick)),checksum(save.game))
  save.game.stances[1]=1
  assert.throws(()=>checkSave(save),/Diplomatie/)
  await host.start()
  const x=await host.connect(),y=await host.connect()
  await x.join({token})
  await y.join({token:second.token})
  assert.deepEqual((await y.state()).game.stances,[2,0])
  y.send({type:'command',seq:1,cmd:stance(1)})
  const result=await x.state(s=>s.game.winner!==null)
  assert.equal(result.game.victors,3)
  await host.stop()
  const final=JSON.parse(await host.snapshot())
  checkSave(final)
  assert.equal(checksum(replay(final.replay,final.game.tick)),checksum(final.game))
})

test('breaking an alliance revokes private messages and flares in both directions',async t=>{
  const host=await setup(t)
  const a=await host.connect(),b=await host.connect(),c=await host.connect()
  await a.join({count:3,lobby:true})
  await b.join()
  await c.join()
  b.send({type:'team',team:0})
  await a.state(s=>s.lobby?.teams[1]===0&&s.online.length===3)
  for(const client of [a,b,c])client.send({type:'ready',ready:true})
  await a.state(s=>s.lobby?.ready.every(Boolean))
  a.send({type:'start'})
  await a.state(s=>s.game.tick>0)
  a.send({type:'chat',text:'together'})
  assert.equal((await b.chat()).text,'together')
  assert.equal((await a.chat()).text,'together')
  a.send({type:'command',seq:1,cmd:stance(0)})
  await b.state(s=>s.game.stances?.[0]===0)
  for(const sender of [a,b]){
    sender.send({type:'chat',text:'private'})
    assert.equal((await sender.chat()).text,'private')
    await sender.reject({type:'flare',version:1,x:0,z:0})
  }
  for(const sender of [a,b]){
    sender.send({type:'chat',channel:'all',text:'public'})
    for(const seat of [a,b,c])assert.equal((await seat.chat()).text,'public')
  }
})

test('locked lobby rejects the whole combined order and still permits tribute alone',async t=>{
  const host=await setup(t)
  const a=await host.connect(),b=await host.connect()
  await a.join({count:2,lobby:true,settings:{lockTeams:true}})
  await b.join()
  for(const client of [a,b])client.send({type:'ready',ready:true})
  await a.state(s=>s.lobby?.ready.every(Boolean))
  a.send({type:'start'})
  const start=await a.state(s=>s.game.tick>0)
  const gifts=[{to:1,food:100}]
  await a.reject({type:'command',seq:1,cmd:stance(2,gifts)})
  a.send({type:'command',seq:2,cmd:{type:'tribute',gifts}})
  const end=await a.state(s=>s.game.players[0].food<start.game.players[0].food)
  assert.deepEqual(end.game.stances,[0,0])
  assert.equal(start.game.players[0].food-end.game.players[0].food,140)
})

test('failed payments keep all eight stances and stocks intact, including after a prior rejection',()=>{
  const game=createGame(8)
  game.diplomacy=1
  game.stances=Array(8).fill(0)
  const donor=game.players[7]
  donor.food=250
  const gifts=[{to:0,food:100},{to:6,food:100}]
  const malformed=[{to:0,food:100},{to:6,fish:100}]
  const before=structuredClone(game)
  for(const [cmd,error] of [
    [stance(65,gifts),'resources'],[stance(128,malformed),'diplomacy'],
    [stance(0,malformed),'diplomacy'],[stance(65,malformed),'tribute'],
    [stance(65,[...gifts,{to:8,food:100}]),'tribute'],
    [stance(65,[...gifts,{to:0,wood:100}]),'tribute'],
  ]){
    assert.equal(command(game,7,cmd),error)
    assert.deepEqual(game,before)
  }
  donor.tech.push('commercialLaw')
  assert.equal(command(game,7,stance(65,gifts)),null)
  assert.equal(donor.food,0)
  assert.equal(game.stances[7],65)
  assert.equal(game.players[0].food,before.players[0].food+100)
  assert.equal(game.players[6].food,before.players[6].food+100)
  assert.equal(command(game,7,stance(0)),null)
  assert.deepEqual(game.stances,before.stances)
})
