import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step,hostile,withRoles} from '../src/sim.js'
import {checkpoint,checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {initialStances} from '../web/diplomacy.js'
import {advanceWonders} from '../src/wonders.js'
import {checkSite} from '../web/construction.js'
import {wonderTypes,wonders} from '../web/wonders.js'
import {babelTargets,populationDelta,wonderSight,wonderStep} from '../web/wonder-effects.js'
import {settingsFor} from '../web/epochs.js'
import {structureID,targetFamily} from '../src/damage.js'

const options={startEpoch:14,stock:'deathmatch',wonderTarget:1,wonderSeconds:60}
const build=kind=>({type:'build',ids:[3,4,5,6],kind,x:-23.83720930232552,z:9.883720930232684})
const advance=(game,ticks)=>{while(ticks--)step(game)}
function complete(game,owner,type='babel'){
  const e={id:game.nextId++,owner,type,x:-25,z:11,queue:[],hp:3500,maxHp:3500,buildLeft:0,buildTotal:1800}
  game.entities.push(e)
  return e
}

for(const profile of ['EE','AoC']){
  test(profile+' wonder preview and build agree at both riverbanks and all four map edges',()=>{
    for(const kind of wonderTypes)for(const sign of [-1,1]){
      const game=createGame(2,{profile,...options})
      const before=checksum(game)
      const preview=cmd=>checkSite(game.entities,0,kind,cmd,game.settings).error
      for(const [x,z] of [[46.00001,-8],[46,-7.99999],[0,46.00001]]){
        const cmd={...build(kind),x:sign*x,z:sign*z}
        assert.equal(preview(cmd),'position')
        assert.equal(command(game,0,cmd),'position')
        assert.equal(checksum(game),before)
      }
      for(const [x,z] of [[46,-8],[0,46]]){
        const cmd={...build(kind),x:sign*x,z:sign*z}
        assert.equal(preview(cmd),undefined)
        assert.equal(command(game,0,cmd),null)
        const site=game.entities.at(-1)
        assert.deepEqual([site.x,site.z],[cmd.x,cmd.z])
      }
    }
  })

  test(profile+' six wonder foundations charge three resources, cancel exactly and retain free coordinates',()=>{
    for(const kind of wonderTypes){
      const game=createGame(2,{profile,...options})
      const order=build(kind),player=game.players[0],stock=structuredClone(player)
      assert.equal(command(game,0,order),null)
      const site=game.entities.at(-1)
      assert.equal(site.type,kind)
      assert.equal(targetFamily(structureID(profile,kind)),3)
      assert.deepEqual([site.x,site.z,site.buildLeft],[order.x,order.z,1800])
      assert.equal(command(game,0,order),'occupied')
      for(const key of ['wood','stone',wonders[kind][1]])assert.equal(stock[key]-player[key],500)
      assert.equal(command(game,0,{type:'abandon',ids:[site.id]}),null)
      assert.deepEqual(player,stock)
    }
  })

  test(profile+' live build, save, replay, public clock and private site survive to victory',()=>{
    const game=createGame(2,{profile,...options})
    const data={version:1,seats:['a','b'],game,fog:updateVision(game)}
    data.replay=recordFrom(game,data.fog)
    const cmd=build('babel')
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,1,cmd)
    const site=game.entities.at(-1)
    for(let i=0;i<2000&&game.winner===null;i++){
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
      if(i===200||game.wonderClocks[0]?.elapsed===599){
        const copy=JSON.parse(JSON.stringify(encodeMatch(data)))
        checkSave({...copy.payload,format:copy.format})
        assert.equal(checksum(replay(copy.payload.replay,game.tick)),checksum(game))
      }
      if(site.buildLeft)assert.equal(game.wonderClocks.length,0)
    }
    assert.equal(game.winner,0)
    assert.equal(game.wonderVictory,true)
    assert.deepEqual(game.wonderClocks,[{members:1,elapsed:600}])
    const view=playerView(game,1,data.fog[1])
    assert.deepEqual(view.wonderClocks,game.wonderClocks)
    assert.ok(!view.entities.some(e=>e.id===site.id))
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    checkSave(data)
    site.buildTotal=0
    assert.throws(()=>checkSave(data),/Wunder/)
  })
}

test('wonder victory is optional, copper is the minimum and the first playable age is excluded before Nano',()=>{
  const game=createGame(2,{startEpoch:3,stock:'deathmatch'})
  assert.equal(command(game,0,build('zeus')),'epoch')
  game.players[0].epoch=4
  assert.equal(command(game,0,build('zeus')),null)
  advance(game,1700)
  assert.equal(game.entities.at(-1).buildLeft,0)
  assert.equal(game.winner,null)
  assert.equal(game.wonderClocks,undefined)
  for(const settings of [{wonderTarget:0},{wonderTarget:7},{wonderTarget:1.5},{wonderSeconds:1},{wonderTarget:1,wonderSeconds:'60'}])
    assert.throws(()=>settingsFor(settings))
})

test('alliance in the last tick resets the hold, identical copies count and losing one stops the clock',()=>{
  const teams=[0,1,2]
  const game=withRoles({...createGame(3,{...options,wonderTarget:2}),teams},teams.map(()=>'human'))
  Object.assign(game,{diplomacy:1,stances:initialStances(teams)})
  complete(game,0)
  const second=complete(game,0)
  advance(game,599)
  assert.equal(game.wonderClocks[0].elapsed,599)
  for(const owner of [0,1])assert.equal(command(game,owner,{type:'diplomacy',version:1,mask:1<<(1-owner),gifts:[]}),null)
  step(game)
  assert.deepEqual(game.wonderClocks,[{members:3,elapsed:0}])
  advance(game,599)
  second.hp=0
  step(game)
  assert.equal(game.winner,null)
  assert.deepEqual(game.wonderClocks,[])
  complete(game,1,'colosseum')
  advance(game,600)
  assert.equal(game.victors,3)
  assert.equal(game.wonderVictory,true)
})

for(const profile of ['EE','AoC']){
  test(profile+' breaking an alliance one tick before victory discards the joint clock',()=>{
    for(const keepsTarget of [false,true]){
      const teams=[0,0,2]
      const game=withRoles({...createGame(3,{profile,...options,wonderTarget:2}),teams},teams.map(()=>'human'))
      Object.assign(game,{diplomacy:1,stances:initialStances(teams)})
      complete(game,0)
      complete(game,keepsTarget?0:1,'pharos')
      advance(game,599)
      assert.deepEqual(game.wonderClocks,[{members:3,elapsed:599}])
      assert.equal(command(game,0,{type:'diplomacy',version:1,mask:0,gifts:[]}),null)
      step(game)
      assert.equal(game.winner,null)
      assert.deepEqual(game.wonderClocks,keepsTarget?[{members:1,elapsed:1}]:[])
    }
  })

  test(profile+' every target and duration requires the full uninterrupted hold',()=>{
    for(const wonderSeconds of [60,180,300,600])for(let wonderTarget=1;wonderTarget<=6;wonderTarget++){
      const game=createGame(2,{profile,...options,wonderTarget,wonderSeconds})
      for(let i=0;i<wonderTarget-1;i++)complete(game,0)
      step(game)
      assert.deepEqual(game.wonderClocks,[])
      complete(game,0)
      step(game)
      assert.deepEqual(game.wonderClocks,[{members:1,elapsed:1}])
      const end=wonderSeconds*10
      for(let elapsed=1;elapsed<end-2;elapsed++)advanceWonders(game,3)
      step(game)
      assert.equal(game.winner,null)
      step(game)
      assert.equal(game.winner,0)
      assert.equal(game.wonderVictory,true)
      assert.deepEqual(game.wonderClocks,[{members:1,elapsed:end}])
    }
  })
}

// Probe effects on a copy so the replay contains only real construction orders.
function checkEffect(original,kind,active){
  const game=structuredClone(original)
  const add=(type,owner=0)=>{
    const entity={id:game.nextId++,type,owner,x:0,z:0,hp:50,maxHp:100}
    game.entities.push(entity)
    return entity
  }
  switch(kind){
    case 'babel': {
      const priest=add('priest'),target=add('soldier',1),extra=add('soldier',1)
      assert.deepEqual(babelTargets(game,priest,target,hostile),active?[extra]:[])
      break
    }
    case 'ishtar': {
      const tower=add('tower')
      wonderStep(game)
      assert.equal(tower.maxHp,active?150:100)
      break
    }
    case 'zeus': {
      const worker=add('villager')
      game.tick+=10-game.tick%10
      wonderStep(game)
      assert.equal(worker.hp,active?51:50)
      break
    }
    case 'alexandria':
      assert.equal(wonderSight(game,0,add('tower',1)),active)
      break
    case 'pharos':
      assert.equal(wonderSight(game,0,add('boat',1)),active)
      break
    case 'colosseum':
      assert.deepEqual([populationDelta(game,0),populationDelta(game,1)],active?[5,-5]:[0,0])
      break
    default: assert.fail(kind)
  }
}

for(const profile of ['EE','AoC'])for(const kind of wonderTypes){
  test(profile+' '+kind+' duplicate completion and effects with and without wonder victory',()=>{
    for(const enabled of [false,true]){
      const game=createGame(2,{profile,startEpoch:14,stock:'deathmatch',worldLimit:200,
        ...(enabled?{wonderTarget:2,wonderSeconds:60}:{})})
      const data={version:1,seats:['a','b'],game,fog:updateVision(game)}
      data.replay=recordFrom(game,data.fog)
      const sites=[]
      for(const order of [build(kind),{...build(kind),x:-3.125}]){
        assert.equal(command(game,0,order),null)
        const site=game.entities.at(-1)
        assert.deepEqual([site.x,site.z],[order.x,order.z])
        sites.push(site)
        recordOrder(data,0,sites.length,order)
        checkEffect(game,kind,sites.length===2)
        for(let i=0;i<2000&&site.buildLeft;i++){
          assert.deepEqual(game.wonderClocks??[],[])
          step(game)
        }
        assert.equal(site.buildLeft,0)
        checkEffect(game,kind,true)
      }
      assert.deepEqual(game.wonderClocks??[],enabled?[{members:1,elapsed:1}]:[])
      advance(game,598)
      assert.equal(game.winner,null)
      step(game)
      assert.equal(game.winner,enabled?0:null)
      assert.deepEqual(game.wonderClocks??[],enabled?[{members:1,elapsed:600}]:[])
      data.fog=updateVision(game,data.fog)
      checkSave(data)
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
      sites[0].hp=0
      checkEffect(game,kind,true)
      sites[1].hp=0
      checkEffect(game,kind,false)
    }
  })

  test(profile+' '+kind+' six is a victory setting, a seventh foundation is accepted',()=>{
    const game=createGame(2,{profile,...options,wonderTarget:6})
    for(const [x,z] of [[-23.837,9.883],[-3.125,9.883],[-34.8,11.38],[-34.64,23.91],
      [-34.34,35.6],[-20.8,34.9],[-6.85,36.16]]){
      const order={...build(kind),x,z}
      assert.equal(command(game,0,order),null)
      assert.equal(command(game,0,order),'occupied')
    }
    assert.equal(game.entities.filter(e=>e.type===kind&&e.buildLeft).length,7)
  })
}

for(const profile of ['EE','AoC']){
  test(profile+' final tribute and reciprocal peace resolve before wonder victory in the same tick',()=>{
    const teams=[0,1]
    const game=withRoles({...createGame(2,{profile,...options}),teams},['human','human'])
    Object.assign(game,{diplomacy:1,stances:initialStances(teams)})
    const data={version:1,seats:['a','b'],game,fog:updateVision(game)}
    data.replay=recordFrom(game,data.fog)
    const order=build('babel')
    assert.equal(command(game,0,order),null)
    recordOrder(data,0,1,order)
    while(game.tick<2000&&game.wonderClocks[0]?.elapsed!==599){
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
    assert.deepEqual(game.wonderClocks,[{members:1,elapsed:599}])

    // The unilateral offer is a control. Mutual peace must take precedence
    // regardless of which player submits the combined payment and offer first.
    for(const seats of [[0],[0,1],[1,0]]){
      const room=structuredClone(data)
      const [payer,recipient]=room.game.players
      const wood=[payer.wood,recipient.wood]
      for(const player of seats){
        const gifts=player===0?[{to:1,wood:100}]:[]
        const cmd={type:'diplomacy',version:1,mask:1<<(1-player),gifts}
        assert.equal(command(room.game,player,cmd),null)
        recordOrder(room,player,player===0?2:1,cmd)
      }
      assert.equal(room.game.winner,null)
      assert.deepEqual([payer.wood,recipient.wood],[wood[0]-125,wood[1]+100])
      const saved=JSON.parse(JSON.stringify(room))
      checkSave(saved)
      const mutual=seats.length===2
      for(const state of [room,saved]){
        step(state.game)
        state.fog=updateVision(state.game,state.fog)
        checkpoint(state)
        assert.equal(state.game.winner,0)
        assert.equal(state.game.victors,mutual?3:1)
        assert.equal(state.game.wonderVictory,mutual?undefined:true)
        assert.equal(state.game.wonderClocks[0].elapsed,mutual?599:600)
        checkSave(state)
        assert.equal(checksum(replay(state.replay,state.game.tick)),checksum(state.game))
      }
      assert.deepEqual(room.replay.checks,saved.replay.checks)
    }
  })
}
