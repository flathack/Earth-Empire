import test from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './helpers/lobby.js'
import {stories,storyPack,sharedLearningChapters,divergingLearningChapters} from '../web/stories.js'
import {checkScenario} from '../web/scenarios.js'
import {available,enabled,technologies} from '../web/research.js'
import {checkSite} from '../web/construction.js'
import {worldSize} from '../web/terrain-rules.js'
import {kernel} from '../web/kernel.js'
import {createGame,command,step} from '../src/sim.js'
import {runComputers} from '../src/computers.js'
import {updateVision,canTarget,playerView} from '../src/visibility.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay,checkpoint} from '../src/replay.js'

const expansionCampaigns=stories.filter(b=>b.profile==='AoC'&&b.id!=='schule-aoc')
const aocLearning=storyPack('schule-aoc')
const eeLearning=storyPack('schule')

function start(script){
  const game=createGame(2,{},script)
  game.roles=['human','computer']
  const fog=updateVision(game)
  return {version:1,game,replay:recordFrom(game,fog),fog,solo:true,seats:['local','computer']}
}

function findDockSite(game,town){
  worldSize(game.settings)
  const ptr=kernel.terrain_harbor(0)
  if(ptr){
    const [x,z]=new Float64Array(kernel.memory.buffer,ptr,6)
    if(!checkSite(game.entities,0,'dock',{x,z},game.settings).error)return {x,z}
  }
  const options=[]
  for(let x=town.x-26;x<=town.x+26;x+=1.25)for(let z=town.z-26;z<=town.z+26;z+=1.25){
    if(!checkSite(game.entities,0,'dock',{x,z},game.settings).error)
      options.push({x,z,d:Math.hypot(x-town.x,z-town.z)})
  }
  assert.ok(options.length>0,'dock site')
  return options.sort((a,b)=>a.d-b.d)[0]
}

function play(s){
  const data=start(s)
  const {game}=data
  let seq=0
  function send(cmd){
    assert.ok(canTarget(game,data.fog[0],cmd),s.title+' target '+JSON.stringify(cmd))
    assert.equal(command(game,0,cmd),null,s.title+' cmd '+JSON.stringify(cmd))
    recordOrder(data,0,++seq,cmd)
  }
  function wait(done){
    const limit=game.tick+900
    while(!done()&&game.winner==null&&game.tick<limit){
      runComputers(data,command)
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
    assert.ok(done(),s.title+' tick '+game.tick+' '+JSON.stringify(game.mission.history))
  }
  const own=type=>game.entities.filter(e=>e.type===type&&e.owner===0)
  const ready=type=>own(type).filter(e=>!e.planned&&!e.buildLeft)
  const ids=type=>own(type).map(e=>e.id)
  const town=own('town')[0]
  const p=game.players[0]
  const buildingGoals={
    houses:'house',barracks:'barracks',hospitals:'hospital',
    temples:'temple',granaries:'granary',universities:'university',docks:'dock',
  }
  function build(kind){
    const before=ready(kind).length
    let site
    if(kind==='dock'){
      site=findDockSite(game,town)
    }else{
      const units=own('villager'),options=[]
      for(let x=town.x-13;x<=town.x+13;x+=.75)for(let z=town.z-13;z<=town.z+13;z+=.75){
        if(!checkSite(game.entities,0,kind,{x,z},game.settings).error&&
          units.every(u=>Math.hypot(x-u.x,z-u.z)>2.6)){
          options.push({x,z,d:Math.hypot(x-units[0].x,z-units[0].z)})
        }
      }
      assert.ok(options.length>0,s.title+' site '+kind)
      site=options.sort((a,b)=>a.d-b.d)[0]
    }
    send({type:'build',ids:ids('villager'),kind,x:site.x,z:site.z})
    wait(()=>ready(kind).length>before)
  }

  for(const [i,r] of s.rules.entries()){
    if(r.then!=='goal'||game.mission.history[i][0])continue
    const {when,need}=r
    if(when==='enter'){
      const {x,z}=s.areas.find(a=>a.id===r.area)
      send({type:'move',ids:[...ids('soldier'),...ids('villager')].slice(0,need),x,z})
    }else if(when==='defeated'){
      send({type:'attack',ids:ids('soldier'),target:game.mission.opponents[0]})
    }else if(when==='citizens'||when==='soldiers'){
      const citizen=when==='citizens',kind=citizen?'villager':'soldier'
      while(own(kind).length<need&&game.winner==null&&!game.mission.history[i][0]){
        // Clear any nearby enemy raider before counting replacement soldiers.
        if(!citizen){
          const raider=game.entities.find(e=>e.owner===1&&e.type==='soldier'&&Math.hypot(e.x-town.x,e.z-town.z)<24&&
            canTarget(game,data.fog[0],{type:'attack',ids:ids('soldier'),target:e.id}))
          if(raider&&ids('soldier').length)send({type:'attack',ids:ids('soldier'),target:raider.id})
        }
        const site=citizen?town:ready('barracks')[0]
        const queued=site.queue.filter(j=>j.kind===kind).length
        for(let j=own(kind).length+queued;j<need;j++)send({type:'train',kind,ids:[site.id]})
        const targetTick=game.tick+10
        wait(()=>game.tick>=targetTick||game.mission.history[i][0]===1)
      }
    }else if(when==='priests'||when==='prophets'){
      const kind=when==='priests'?'priest':'prophet'
      if(!ready('temple').length)build('temple')
      const temple=ready('temple')[0]
      for(let j=own(kind).length;j<need;j++)send({type:'train',kind,ids:[temple.id]})
    }else if(when==='boats'){
      if(!ready('dock').length)build('dock')
      const dock=ready('dock')[0]
      for(let j=own('boat').length;j<need;j++)send({type:'train',kind:'boat',ids:[dock.id]})
    }else if(when==='wood'||when==='food'){
      const source=when==='food'?'berries':'tree'
      const near=e=>Math.hypot(e.x-town.x,e.z-town.z)
      const target=game.entities.filter(e=>e.type===source).sort((a,b)=>near(a)-near(b))[0]
      send({type:'gather',ids:ids('villager'),target:target.id})
    }else if(when==='research'){
      const sites=['university','town','hospital','temple'].filter(t=>ready(t).length)
      const tech=technologies.find(t=>sites.includes(t.site)&&enabled(game,t)&&available(p,t))
      assert.ok(tech,s.title+' research')
      send({type:'research',ids:[ready(tech.site)[0].id],kind:tech.id})
    }else if(when==='expansionTech'){
      if(!ready('temple').length)build('temple')
      const temple=ready('temple')[0]
      for(const id of ['priestHp5','prophetHp4'].slice(0,need)){
        send({type:'research',ids:[temple.id],kind:id})
        wait(()=>p.tech.includes(id))
      }
    }else if(buildingGoals[when]){
      const kind=buildingGoals[when]
      for(let j=ready(kind).length;j<need;j++)build(kind)
    }else{
      assert.fail('Unhandled goal '+when)
    }
    wait(()=>game.mission.history[i][0]===1)
  }
  wait(()=>game.winner!==null)
  assert.equal(game.winner,0,s.title)
  const goals=playerView(game,0,data.fog[0]).mission.goals
  assert.ok(goals.length>0&&goals.every(g=>g.done))
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  assert.equal(saved.format.components.scenario,s.version)
  assert.equal(saved.format.components.faith,s.profile==='AoC'?2:1)
  assert.equal(checksum(replay(saved.replay,game.tick)),checksum(game))
  return game.tick
}

test('expansion roster counts, v3 isolation, and EE rejection of AoC triggers',()=>{
  assert.deepEqual(expansionCampaigns.map(b=>storyPack(b.id).chapters.length),[6,6,6])
  assert.equal(expansionCampaigns.reduce((n,b)=>n+storyPack(b.id).chapters.length,0),18)
  assert.equal(aocLearning.chapters.length,8)
  assert.equal(eeLearning.chapters.length,8)

  // AoC Epoch XV expansionTech trigger must fail in EE and in Scenario v2.
  const spaceLesson=aocLearning.chapters[7]
  assert.equal(spaceLesson.version,3)
  assert.equal(spaceLesson.profile,'AoC')
  assert.equal(spaceLesson.age,15)
  assert.throws(()=>checkScenario({...spaceLesson,profile:'EE',age:14}))
  assert.throws(()=>checkScenario({...spaceLesson,profile:'EE'}))
  assert.throws(()=>checkScenario({...spaceLesson,version:2}))

  // Forged save promotion (v2 -> v3) or AoC faith downgrade must fail checkSave.
  const baseData=start(eeLearning.chapters[0])
  baseData.game.scenario=3
  assert.throws(()=>checkSave(baseData),IncompatibleSave)
  const aocData=start(spaceLesson)
  aocData.game.faith=1
  assert.throws(()=>checkSave(aocData),IncompatibleSave)
})

// Shared test ONLY for the 5 confirmed-identical learning lessons (1, 2, 3, 4, 6).
for(const index of sharedLearningChapters){
  test('shared learning lesson '+(index+1)+' matches between EE and AoC',()=>{
    const ee=eeLearning.chapters[index]
    const aoc=aocLearning.chapters[index]
    assert.deepEqual({...aoc,profile:'EE'},ee)
    const wonEe=play(ee),wonAoc=play(aoc)
    assert.equal(wonAoc,wonEe)
    for(const s of [ee,aoc]){
      const g=createGame(2,{},s),end=s.rules.at(-1).at
      while(g.tick<end&&g.winner===null)step(g)
      assert.equal(g.winner,1)
      assert.equal(g.tick,end)
    }
    console.log('learning-shared',index+1,ee.seed,wonEe,ee.rules.at(-1).at)
  })
}

// Separate tests for the 3 diverging learning lessons (Building Up, Combat & Defense, Priests & Prophets).
for(const index of divergingLearningChapters){
  test('diverging learning lesson '+(index+1)+' differs meaningfully between EE and AoC',()=>{
    const ee=eeLearning.chapters[index]
    const aoc=aocLearning.chapters[index]
    assert.equal(ee.version,2)
    assert.equal(aoc.version,3)
    assert.notEqual(ee.title,aoc.title)
    assert.notEqual(ee.seed,aoc.seed)
    const wonEe=play(ee),wonAoc=play(aoc)
    const gAoc=createGame(2,{},aoc),endAoc=aoc.rules.at(-1).at
    while(gAoc.tick<endAoc&&gAoc.winner===null)step(gAoc)
    assert.equal(gAoc.winner,1)
    assert.equal(gAoc.tick,endAoc)
    console.log('learning-diverging',index+1,'EE:',ee.seed,wonEe,'AoC:',aoc.seed,wonAoc,endAoc)
  })
}

// Individual acceptance tests for all 18 AoC expansion campaign scenarios (win, save, replay, timeout defeat).
for(const b of expansionCampaigns)for(const [i,s] of storyPack(b.id).chapters.entries()){
  test(b.id+' '+(i+1)+' · '+s.title,()=>{
    assert.equal(s.profile,'AoC')
    assert.equal(s.version,3)
    const won=play(s)
    const game=createGame(2,{},s)
    const end=s.rules.at(-1).at
    while(game.tick<end&&game.winner===null)step(game)
    assert.equal(game.winner,1)
    assert.equal(game.tick,end)
    console.log('aoc-story',b.id,i+1,s.seed,won,end)
  })
}

test('native earth-web persists and restores EE v2 and AoC v3 Epoch XV scenarios with replay parity',async t=>{
  for(const [script,expectedScenario,expectedFaith] of [
    [eeLearning.chapters[0],2,1],
    [aocLearning.chapters[7],3,2],
  ]){
    const host=await setup(t)
    const a=await host.connect()
    const {token}=await a.join({solo:true,scenario:script})
    const initial=await a.state(s=>s.game.mission&&s.game.tick>=1)
    assert.equal(initial.game.settings.profile,script.profile)
    assert.equal(initial.game.settings.startEpoch,script.age)
    const town=initial.game.entities.find(e=>e.type==='town'&&e.owner===0)
    a.send({type:'command',seq:1,cmd:{type:'train',ids:[town.id],kind:'villager'}})
    await a.state(s=>s.game.entities.find(e=>e.id===town.id)?.queue?.length===1)
    await a.close()
    await host.stop()
    const saved=JSON.parse(await host.snapshot())
    checkSave(saved)
    assert.equal(saved.format.components.scenario,expectedScenario)
    assert.equal(saved.format.components.faith,expectedFaith)
    assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(saved.game))
    await host.start()
    const back=await host.connect()
    await back.join({token,solo:true})
    const restored=await back.state(s=>s.game.mission&&s.game.tick>=saved.game.tick)
    assert.equal(restored.game.mission.title,script.title)
    assert.equal(restored.game.mission.goals.length,script.rules.filter(r=>r.then==='goal').length)
    await back.close()
    await host.stop()
  }
})
