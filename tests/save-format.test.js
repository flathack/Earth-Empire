import {techById} from '../web/research.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createGame,command,step} from '../src/sim.js'
import {checkSave,saveMatch,IncompatibleSave,encodeCommit,encodeMatch} from '../src/saves.js'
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
  for(const profile of ['EE','AoC'])for(const movement of [undefined,1,2,3,4,5,6,7,8]){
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
  for(const key of ['movement','construction','harvest','hunting','fishing','navy','ballistics','transport','foraging','shipyard','attributes','ward','medicine','faith'])delete game[key]
  for(const e of game.entities)delete e.staff
  for(const p of game.players)p.tech=p.tech.filter(id=>techById.get(id).site!=='temple')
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

for(const profile of ['EE','AoC'])test(profile+' wild food research survives a save one tick before completion',t=>{
  const game=createGame(2,{profile,startEpoch:3})
  const data=room(game),file=path(t)
  const town=game.entities.find(e=>e.type==='town'&&e.owner===0)
  const cmd={type:'research',ids:[town.id],kind:'flintTools'}
  const food=game.players[0].food
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  assert.equal(command(game,0,cmd),'queued')
  assert.equal(game.players[0].food,food-75)
  for(let i=0;i<49;i++)step(game)
  data.fog=updateVision(game,data.fog)
  assert.equal(town.queue[0].left,1)
  saveMatch(file,data,true)
  const loaded=read(file)
  checkSave(loaded)
  assert.equal(loaded.format.components.foraging,1)
  assert.equal(loaded.game.players[0].tech.includes(cmd.kind),false)
  step(loaded.game)
  step(game)
  assert.equal(checksum(loaded.game),checksum(game))
  assert.equal(checksum(replay(data.replay,50)),checksum(game))
  assert.equal(command(loaded.game,0,cmd),'epoch')
  assert.equal(loaded.game.players[0].tech.filter(id=>id===cmd.kind).length,1)
  assert.equal(loaded.game.players[1].tech.includes(cmd.kind),false)
})

test('old saves keep their research options and cannot mix foraging revisions',t=>{
  const data=room(),file=path(t)
  delete data.game.foraging
  assert.throws(()=>checkSave(data),IncompatibleSave)
  delete data.replay.initial.game.foraging
  saveMatch(file,data,true)
  const saved=read(file)
  checkSave(saved)
  assert.ok(!('foraging' in saved.format.components))
  const town=saved.game.entities.find(e=>e.type==='town'&&e.owner===0)
  assert.equal(command(saved.game,0,{type:'research',ids:[town.id],kind:'flintTools'}),'invalid')
})

test('native commit bytes match the existing envelope across migration and Unicode',t=>{
  const file=path(t)
  for(const profile of ['EE','AoC']){
    const data=room(createGame(2,{profile}))
    data.note='Küste "Süd" 🌊\n\\'
    for(const input of [data,JSON.parse(JSON.stringify({...data,version:2,format:{checksum:'old'}}))]){
      const {payload,format}=encodeMatch(input)
      const commit=encodeCommit(input)
      assert.ok(Buffer.isBuffer(commit.bytes))
      assert.ok(commit.bytes.length>JSON.stringify(payload).length)
      assert.equal(commit.bytes.toString(),JSON.stringify(payload))
      assert.equal(commit.format,JSON.stringify(format))
      assert.equal(format.checksum,checksum(payload))
      saveMatch(file,input)
      assert.equal(readFileSync(file,'utf8'),commit.bytes.toString().slice(0,-1)+',"format":'+commit.format+'}')
    }
  }
})
