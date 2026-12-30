import test from 'node:test'
import assert from 'node:assert/strict'
import {example,template,rule,checkCampaign,checkScenario} from '../web/scenarios.js'
import {createGame,step,command} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {playerView,updateVision} from '../src/visibility.js'
import {recordFrom,recordOrder,checksum,replay} from '../src/replay.js'
import {setup} from './helpers/lobby.js'

test('scenario import checks version, map, areas, land, roles, collisions, effect references and timers',()=>{
  const pack=example()
  assert.deepEqual(checkCampaign(JSON.parse(JSON.stringify(pack))),pack)
  assert.throws(()=>checkCampaign({...pack,chapters:[]}))
  for(const change of [
    s=>s.version=4,s=>s.title='',s=>s.age=15,s=>s.players[1].food=-1,s=>s.terrain=7,s=>s.areas.push(s.areas[0]),
    s=>s.areas[0].x=500,s=>s.objects[0].side=-1,s=>s.objects[0].x=-51,s=>s.objects[0].z=0,
    s=>s.objects.push(s.objects[0]),s=>Object.assign(s.objects[0],{x:-10,z:16}),
    s=>s.rules[0].period=0,s=>s.rules[0].then='code',s=>s.rules[1].target='missing',
    s=>s.rules[2].area='other',s=>s.rules.splice(2,1),s=>s.rules[1].at=0,s=>s.extra=true,
  ]){
    const c=structuredClone(pack)
    c.chapters[1]=template()
    change(c.chapters[1])
    assert.throws(()=>checkCampaign(c),/Kapitel 2/,String(change))
  }
})

test('all seven landscapes and eight sizes accept the same script without objects',()=>{
  for(let terrain=0;terrain<7;terrain++)for(let size=0;size<8;size++){
    const s={...template(),terrain,size,seed:42,objects:[]}
    checkScenario(s)
    const game=createGame(2,{},s)
    assert.equal(game.settings.terrainKind,terrain)
    assert.equal(game.settings.mapSize,size)
    assert.equal(game.settings.seed,42)
    assert.equal(game.players[1].food,900)
    step(game)
    assert.equal(game.mission.message.tick,1)
  }
})
for(const profile of ['EE','AoC']){
  test(profile+' original two chapters, free coordinates, player orders, defeat and replay',()=>{
    for(const [index,s] of example().chapters.entries()){
      s.profile=profile
      const game=createGame(2,{},s)
      const unit=game.entities.at(-1)
      if(!index)assert.deepEqual([unit.x,unit.z],[-6.125,7.25])
      const data={game,replay:recordFrom(game,updateVision(game))}
      const cmd=index?{type:'train',kind:'villager',ids:[1]}:{type:'move',ids:[unit.id],x:0,z:7}
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,1,cmd)
      while(game.winner===null&&game.tick<200)step(game)
      assert.equal(game.winner,0)
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
      const timeout=createGame(2,{},s)
      for(let i=0;i<1800;i++)step(timeout)
      assert.equal(timeout.winner,1)
    }
  })
}
test('effects evaluate the same snapshot and repeat exactly, camera and messages are filtered',()=>{
  const s=template()
  s.rules.push(rule({then:'wood',value:15,count:3,period:10}),
    rule({then:'reinforce',target:'Furt',at:31}),rule({when:'wood',need:595,then:'food',value:10}))
  const game=createGame(2,{},s)
  for(let i=0;i<21;i++)step(game)
  assert.equal(game.players[0].wood,595)
  assert.equal(game.players[0].food,1200)
  const fog=updateVision(game)
  assert.deepEqual(playerView(game,0,fog[0]).mission.camera,{tick:10,x:0,z:7,r:2.5})
  assert.equal(playerView(game,0,fog[0]).mission.script,undefined)
  assert.equal(playerView(game,1,fog[1]).mission,undefined)
  step(game)
  assert.equal(game.players[0].food,1210)
  for(let i=0;i<10;i++)step(game)
  assert.equal(game.winner,0)
  assert.deepEqual(game.mission.history[4],[3,21])
  assert.deepEqual(game.mission.history[5],[1,31])
})
test('solo gateway rejects invalid scripts and restores counters without duplicating effects',async t=>{
  const host=await setup(t),a=await host.connect()
  const s=template()
  s.rules.push(rule({then:'food',value:123,period:15,count:2}))
  await a.reject({type:'join',room:'bad',scenario:s})
  await a.reject({type:'join',room:'bad',solo:true,scenario:{...s,areas:[]}})
  const {token}=await a.join({solo:true,scenario:s})
  await a.state(p=>p.game.mission?.message?.tick===1)
  await a.close()
  await host.stop()
  const saved=JSON.parse(await host.snapshot())
  checkSave(saved)
  assert.equal(saved.format.components.scenario,1)
  assert.deepEqual(saved.game.mission.history.at(-1),[1,1])
  for(const change of [
    g=>g.mission.script.title='changed',g=>g.mission.history[0][0]=42,g=>g.mission.message.id=3,g=>g.scenario++,
  ]){
    const d=structuredClone(saved)
    delete d.format
    d.version=1
    change(d.game)
    assert.throws(()=>checkSave(d),IncompatibleSave)
  }
  await host.start()
  const b=await host.connect()
  await b.join({token,solo:true})
  const {game}=await b.state(p=>p.game.tick>=16)
  assert.equal(game.players[0].food,1446)
  await b.close()
  await host.stop()
  const end=JSON.parse(await host.snapshot())
  checkSave(end)
  assert.equal(checksum(replay(end.replay,end.game.tick)),checksum(end.game))
})
