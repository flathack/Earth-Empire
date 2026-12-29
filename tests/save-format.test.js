import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createGame,command,step} from '../src/sim.js'
import {checkSave,saveMatch,IncompatibleSave} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checksum,checkpoint} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'

function path(t){
  const dir=mkdtempSync(join(tmpdir(),'earth-save-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return join(dir,'game.json')
}
function room(game=createGame()){
  const fog=updateVision(game)
  return {version:1,seats:[null,null],game,fog,replay:recordFrom(game,fog)}
}
const read=file=>JSON.parse(readFileSync(file,'utf8'))
test('migrate all legacy movement revisions without changing game or replay history',t=>{
  const file=path(t)
  for(const profile of ['EE','AoC'])for(const movement of [undefined,1,2,3,4,5,6,7]){
    const game=createGame(2,{profile,mapType:'plains',seed:0xffffffff})
    if(movement===undefined)delete game.movement
    else game.movement=movement
    const data=room(game)
    const cmd={type:'move',ids:[3],x:0,z:0}
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,1,cmd)
    for(let i=0;i<101;i++){
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
    checkSave(data)
    const before=JSON.stringify(data)
    saveMatch(file,data,true)
    assert.equal(JSON.stringify(data),before)
    assert.equal(readdirSync(join(file,'..')).length,1)
    const restored=read(file)
    checkSave(restored)
    assert.equal(restored.version,2)
    assert.equal(restored.format.components.movement,movement??0)
    assert.equal(restored.format.profile,profile)
    assert.equal(checksum(restored.game),checksum(game))
    assert.equal(checksum(replay(restored.replay,101)),checksum(game))
    saveMatch(file,restored)
    assert.deepEqual(read(file),restored)
  }
})
test('unversioned granary stays unstaffed during historical playback',t=>{
  const game=createGame()
  for(const key of ['movement','construction','harvest','hunting','fishing','ballistics','transport'])delete game[key]
  for(const e of game.entities)delete e.staff
  const data=room(game),file=path(t)
  const cmd={type:'build',kind:'granary',ids:[3],x:-.3449379286933869,z:12.825415381091904}
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  for(let i=0;i<156;i++){
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
  }
  assert.equal(game.entities.at(-1).type,'granary')
  assert.ok(!Object.hasOwn(game.entities.at(-1),'staff'))
  saveMatch(file,data)
  const saved=read(file)
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,156)),checksum(game))
})
test('reject inconsistent component versions, unsafe timestamps and altered payloads',t=>{
  const file=path(t),data=room()
  saveMatch(file,data)
  for(const mutate of [
    d=>d.format.components.timers++,
    d=>d.format.components.ai++,
    d=>d.format.components.cargo++,
    d=>d.format.components.research++,
    d=>d.format.components.orders++,
    d=>d.format.components.movement=0,
    d=>d.format.rules='future',
    d=>d.format.profile='AoC',
    d=>d.version=1,
    d=>delete d.format,
    d=>d.game.players[0].food++,
    d=>d.fog[0].vision='',
    d=>d.seats[0]='changed',
  ]){
    const bad=read(file)
    mutate(bad)
    assert.throws(()=>checkSave(bad),IncompatibleSave)
  }
  for(const mutate of [
    d=>d.game.tick=2**53,
    d=>d.game.tick=-1,
    d=>d.game.tick=.5,
    d=>d.game.construction=1,
    d=>d.game.movement=d.replay.initial.game.movement=2**32+1,
    d=>d.game.harvest=d.replay.initial.game.harvest=0,
    d=>d.replay.checks=[{tick:0},{tick:0}],
    d=>d.replay.orders=[{tick:1,player:0,cmd:{type:'stop'}}],
    d=>d.replay.orders=[{tick:0,player:2,cmd:{type:'stop'}}],
  ]){
    const bad=structuredClone(data)
    mutate(bad)
    assert.throws(()=>checkSave(bad),IncompatibleSave)
  }
  const unknown=read(file)
  unknown.version=999
  assert.throws(()=>saveMatch(file,unknown),IncompatibleSave)
  checkSave(read(file))
})
