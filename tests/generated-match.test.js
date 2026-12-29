import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createGame,step,command} from '../src/sim.js'
import {updateVision,canTarget} from '../src/visibility.js'
import {checkSave,saveMatch} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checkpoint} from '../src/replay.js'
import {terrainHeight,landPoint,boatPoint,worldSize} from '../web/terrain-rules.js'

const options={mapType:'generated',terrainKind:1,mapSize:2,seed:42}
function room(game){
  const fog=updateVision(game)
  return {version:1,game,fog,seats:[null,null],replay:recordFrom(game,fog)}
}
function tick(data){
  step(data.game)
  data.fog=updateVision(data.game,data.fog)
  checkpoint(data)
}
function order(data,cmd){
  assert.ok(canTarget(data.game,data.fog[0],cmd))
  assert.equal(command(data.game,0,cmd),null)
  recordOrder(data,0,data.replay.orders.length+1,cmd)
}
function restore(t,data){
  const dir=mkdtempSync(join(tmpdir(),'generated-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'match.json')
  saveMatch(file,data)
  const loaded=JSON.parse(readFileSync(file,'utf8'))
  checkSave(loaded)
  return loaded
}
test('interleaved maps keep distinct bounds and generated saves reject incompatible versions',t=>{
  const a=createGame(2,options),b=createGame(2,{...options,mapSize:5,terrainKind:3,seed:0xffffffff})
  assert.equal(worldSize(b.settings),448)
  assert.equal(landPoint(a.settings,0,0),false)
  assert.equal(landPoint(b.settings,0,0),true)
  assert.equal(landPoint(a.settings,150,0),false)
  assert.equal(landPoint(b.settings,150,0),true)
  const data=restore(t,room(a))
  for(const field of ['mapPlayers','mapSize','terrainKind','seed','terrainVersion','resourceVersion']){
    const bad=structuredClone(data)
    bad.game.settings[field]++
    assert.throws(()=>checkSave(bad),/Karte/)
    assert.throws(()=>createGame(2,{...options,[field]:-1}))
  }
  assert.throws(()=>createGame(2,{...options,mapPlayers:3}))
  assert.throws(()=>createGame(2,{mapType:'river',mapSize:0}))
})
test('a saved march detours around an inland sea and cannot cross between islands',t=>{
  const data=room(createGame(2,options)),unit=data.game.entities[6]
  const move={type:'move',ids:[unit.id],x:68.64,z:10}
  assert.equal(command(data.game,0,{...move,x:0,z:0}),'position')
  order(data,move)
  tick(data)
  assert.ok(unit.order.path.length>0)
  const loaded=restore(t,data)
  for(let i=0;i<500;i++){
    tick(data);tick(loaded)
    assert.ok(landPoint(data.game.settings,unit.x,unit.z,.35))
  }
  assert.ok(Math.hypot(unit.x-move.x,unit.z-move.z)<.02)
  assert.deepEqual(loaded.game,data.game)
  assert.deepEqual(replay(loaded.replay,loaded.game.tick),loaded.game)
  const island=createGame(2,{...options,terrainKind:6})
  const start=island.entities[6]
  const {x,z}=start
  assert.equal(command(island,0,move),null)
  step(island)
  assert.equal(start.order,null)
  assert.deepEqual([start.x,start.z],[x,z])
})
test('free placement uses exact coordinates beyond the former 50 metre edge',()=>{
  const game=createGame(2,options)
  const site={type:'build',kind:'house',ids:[3],x:-62.51732,z:-8.3611}
  assert.equal(command(game,0,{...site,x:0,z:0}),'position')
  assert.equal(command(game,0,site),null)
  const house=game.entities.at(-1)
  assert.deepEqual([house.x,house.z],[site.x,site.z])
  for(let i=0;i<200;i++)step(game)
  assert.equal(house.buildLeft,0)
})
test('shoreline dock trains a boat, catches and unloads after reload in AoC',t=>{
  const data=room(createGame(2,{...options,profile:'AoC'}))
  const {game}=data
  const site={type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78}
  assert.equal(command(game,0,{...site,x:0,z:0}),'shore')
  order(data,site)
  const dock=game.entities.at(-1)
  for(let i=0;i<200&&dock.buildLeft;i++)tick(data)
  assert.equal(dock.buildLeft,0)
  order(data,{type:'train',kind:'boat',ids:[dock.id]})
  for(let i=0;i<200&&game.entities.at(-1).type!=='boat';i++)tick(data)
  const boat=game.entities.at(-1),fish=game.entities.find(e=>e.type==='fish')
  assert.equal(boat.type,'boat')
  assert.equal(command(game,0,{type:'move',ids:[boat.id],x:dock.x,z:dock.z}),'water')
  order(data,{type:'gather',ids:[boat.id],target:fish.id})
  for(let i=0;i<200&&!boat.load;i++)tick(data)
  assert.ok(boat.load)
  const loaded=restore(t,data),food=game.players[0].food
  for(let i=0;i<200;i++){
    tick(data);tick(loaded)
    assert.ok(boatPoint(game.settings,boat.x,boat.z))
    assert.ok(terrainHeight(game.settings,boat.x,boat.z)<0)
  }
  assert.ok(game.players[0].food>food)
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})
