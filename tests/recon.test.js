import test from 'node:test'
import assert from 'node:assert/strict'
import {riders} from './helpers/recon.js'
import {presetMatch,send,tick,verify} from './preset-match.mjs'
import {command,createGame} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {playerView,updateVision} from '../src/visibility.js'
import {entitySight} from '../web/building-stats.js'

const cast=e=>({type:'recon',version:1,ids:[e.id]})
for(const [epoch,kind] of [[7,'royal-cuirassier'],[8,'carabineer'],[9,'imperial-cuirassier'],[9,'dragoon']]){
  test('AoC mounted reconnaissance, personal sight and reload for '+kind,()=>{
    const {data,rider,enemy}=riders(epoch,kind),g=data.game,p=g.players[0]
    const sight=()=>entitySight(rider,0,g.forts,p,g.tick)
    const visible=()=>{
      data.fog=updateVision(g,data.fog)
      return playerView(g,0,data.fog[0]).entities.some(e=>e.id===enemy.id)
    }
    assert.equal(sight(),22)
    assert.equal(visible(),false)
    for(const invalid of [{...cast(rider),version:2},cast(enemy),{...cast(rider),ids:[rider.id,7]},cast({id:3})])
      assert.ok(command(g,0,invalid))
    send(data,cast(rider))
    assert.equal(sight(),32)
    assert.ok(visible())
    assert.equal(playerView(g,1,data.fog[1]).players[0],null)
    tick(g,99)
    assert.ok(visible())
    const restored=verify(data)
    tick(g,1)
    tick(restored.game,1)
    assert.deepEqual(restored.game,g)
    assert.equal(sight(),22)
    assert.equal(visible(),false)
    tick(g,19)
    assert.equal(command(g,0,cast(rider)),'invalid')
    tick(g,1)
    send(data,cast(rider))
    assert.ok(visible())
    const saved=verify(data)
    saved.game.players[0].reconCast.tick--
    assert.throws(()=>checkSave(saved),IncompatibleSave)
  })
}

test('recon cannot be granted by an older save, a foreign preset or an epoch outside VII–IX',()=>{
  const {data,rider}=riders()
  const g=data.game,p=g.players[0]
  p.epoch=10
  assert.ok(command(g,0,cast(rider)))
  p.epoch=7
  delete p.recon
  delete data.replay.initial.game.players[0].recon
  assert.equal(entitySight(rider,0,g.forts,p,g.tick),12)
  assert.ok(command(g,0,cast(rider)))
  verify(data)
  for(const [profile,preset] of [['EE',1],['AoC',21]]){
    const saved=verify(presetMatch(profile,preset,7))
    saved.game.players[0].recon=saved.replay.initial.game.players[0].recon=1
    assert.throws(()=>checkSave(saved),IncompatibleSave)
  }
})

test('continental allies share exact mounted sight until loss of the scout',()=>{
  const {data,rider,enemy}=riders()
  const g=data.game
  g.settings=createGame(3,{profile:'AoC',startEpoch:7,mapType:'generated',terrainKind:3,mapSize:8,seed:42}).settings
  g.contactVision=1
  g.players.push({epoch:7})
  g.roles=['human','human','human']
  g.teams=[0,1,0]
  delete g.diplomacy
  rider.x=500
  rider.z=enemy.z=500
  const sees=(seat,range)=>{
    enemy.x=rider.x+range
    const fog=updateVision(g)
    return playerView(g,seat,fog[seat]).entities.some(e=>e.id===enemy.id)
  }
  for(const seat of [0,2]){
    assert.ok(sees(seat,22))
    assert.ok(!sees(seat,22.001))
  }
  send(data,cast(rider))
  for(const seat of [0,2]){
    assert.ok(sees(seat,32))
    assert.ok(!sees(seat,32.001))
  }
  g.teams[2]=2
  assert.ok(!sees(2,26))
  rider.hp=0
  assert.ok(!sees(0,26))
})

test('Castilian rider keeps mounted reconnaissance across save and replay',()=>{
  const {data,rider}=riders(7,'carabineer',24),g=data.game,p=g.players[0]
  assert.equal(p.civilization.preset,24)
  assert.equal(entitySight(rider,0,g.forts,p,g.tick),22)
  send(data,cast(rider))
  assert.equal(entitySight(rider,0,g.forts,p,g.tick),32)
  verify(data)
})
