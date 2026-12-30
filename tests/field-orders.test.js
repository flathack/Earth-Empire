import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {updateVision,canTarget} from '../src/visibility.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {fieldCare} from '../src/field-care.js'

function setup(profile='EE'){
  const game=createGame(2,{profile,startEpoch:3,stock:'deathmatch'})
  assert.equal(command(game,0,{type:'train',ids:[1],kind:'sargon'}),null)
  while(game.tick<320)step(game)
  const hero=game.entities.find(e=>e.unit==='sargon')
  const patient=game.entities.find(e=>e.id===3)
  patient.hp=20
  return {game,hero,patient,cmd:{type:'heal',ids:[hero.id],target:3}}
}
for(const profile of ['EE','AoC']){
  test(profile+' directed care follows a patient, restores orders and replays the final pulse',()=>{
    const {game,hero,patient,cmd}=setup(profile)
    const fog=updateVision(game),data={game,version:1,seats:['a','b'],fog,replay:recordFrom(game,fog)}
    assert.ok(canTarget(game,fog[0],cmd,0))
    assert.ok(!canTarget(game,fog[1],cmd,1))
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,1,cmd)
    const move={type:'move',ids:[3],x:-16,z:9}
    assert.equal(command(game,0,move),null)
    recordOrder(data,0,2,move)
    step(game)
    assert.ok(hero.z<16)
    checkSave(data)
    for(const id of [0,hero.id,3.5]){
      const copy=structuredClone(data)
      copy.game.entities.find(e=>e.id===hero.id).order.target=id
      assert.throws(()=>checkSave(copy),IncompatibleSave)
    }
    const restored=structuredClone(game)
    while(game.tick<450){step(game);step(restored)}
    assert.equal(patient.hp,patient.maxHp)
    assert.equal(hero.order,null)
    assert.equal(checksum(game),checksum(restored))
    assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  })
}
test('directed orders take priority over automatic triage and never stack',()=>{
  const {game,hero,patient,cmd}=setup()
  const other=game.entities.find(e=>e.id===4)
  Object.assign(patient,{hp:60,x:-7,z:15})
  Object.assign(other,{hp:5,x:-7,z:14})
  assert.equal(command(game,0,cmd),null)
  fieldCare(game)
  assert.equal(patient.hp,65)
  assert.equal(other.hp,5)
  assert.equal(hero.order,null)
  patient.hp=5
  assert.equal(command(game,0,cmd),null)
  game.entities.unshift({...hero,id:500,order:null})
  fieldCare(game)
  assert.equal(patient.hp,30)
  assert.equal(other.hp,30)
})
test('orders require a living friendly patient and cancel on broken alliances or stop',()=>{
  const {game,hero,patient,cmd}=setup()
  game.heroes=4
  assert.equal(command(game,0,cmd),'healTarget')
  game.heroes=5
  assert.equal(command(game,0,{...cmd,ids:[4]}),'healTarget')
  assert.equal(command(game,0,{...cmd,target:4}),'healTarget')
  assert.equal(command(game,0,cmd),null)
  assert.equal(command(game,0,{type:'stop',ids:[hero.id]}),null)
  assert.equal(hero.order,null)
  patient.owner=1
  game.diplomacy=1
  game.stances=[3,2]
  assert.equal(command(game,0,cmd),'healTarget')
  game.stances[1]=3
  assert.equal(command(game,0,cmd),null)
  game.stances[0]=1
  step(game)
  assert.equal(hero.order,null)
  patient.owner=0
  assert.equal(command(game,0,cmd),null)
  patient.hp=0
  step(game)
  assert.equal(hero.order,null)
})
