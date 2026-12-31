import test from 'node:test'
import assert from 'node:assert/strict'
import {template} from '../web/scenarios.js'
import {command,createGame,step} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {recordFrom,recordOrder,checkpoint,replay,replayCursor,checksum} from '../src/replay.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'

for(const profile of ['EE','AoC'])test(profile+' generated scenarios retain climate revision 3 across load and replay',()=>{
  const script={...template(),version:2,profile,objects:[],terrain:1,size:0,seed:2}
  const game=createGame(2,{},script)
  assert.equal(game.settings.terrainVersion,4)
  // Climate changed in v4, entity placement and resources did not.
  game.settings.terrainVersion=game.mapGenerator.terrainVersion=3
  game.roles=['human','computer']
  const fog=updateVision(game)
  const data={version:1,game,solo:true,seats:['local','computer'],fog,replay:recordFrom(game,fog)}
  step(game)
  data.fog=updateVision(game,fog)
  const {format,payload}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,game.tick)),checksum(game))
  assert.equal(saved.game.settings.terrainVersion,3)
  for(const change of [
    d=>d.game.settings.terrainVersion=4,
    d=>d.replay.initial.game.settings.terrainVersion=4,
    d=>d.game.mapGenerator.terrainVersion=4,
    d=>d.game.settings.seed++,
    d=>{for(const g of [d.game,d.replay.initial.game])g.settings.terrainVersion=g.mapGenerator.terrainVersion=2},
  ]){
    const bad=structuredClone(data)
    change(bad)
    assert.throws(()=>checkSave(bad),IncompatibleSave)
  }
})

function dockLog(historical){
  const game=createGame(2,{profile:'AoC',startEpoch:15,stock:'deathmatch'})
  const citizen=game.entities.find(e=>e.owner===0&&e.type==='villager')
  assert.equal(command(game,0,{type:'build',ids:[citizen.id],kind:'hospital',x:-10.125,z:8.25}),null)
  while(game.tick<325)step(game)
  const site=game.entities.find(e=>e.type==='hospital')
  game.faith=2
  game.transport=2
  delete game.heroes
  const log=recordFrom(game,updateVision(game))
  const data={game,replay:log}
  const cmd={type:'research',ids:[site.id],kind:'spaceDockRepair'}
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  const p=game.players[0]
  assert.deepEqual([p.food,p.gold,p.iron],[15000,9750,9750])
  if(historical)Object.assign(p,{food:14750,gold:9800,iron:10000})
  while(game.tick<405){
    step(game)
    checkpoint(data)
  }
  return data
}

for(const historical of [false,true])test('AoC dock price is resolved before playback, historical='+historical,()=>{
  const {game,replay:log}=dockLog(historical)
  const before=checksum(log),seen=[]
  const result=replay(log,405,g=>seen.push(g.tick))
  assert.equal(checksum(result),checksum(game))
  assert.deepEqual(seen,Array.from({length:80},(_,i)=>326+i))
  const seek=replayCursor(log,2)
  for(const tick of [325,405,350,400,325]){
    const p=seek(tick).game.players[0]
    assert.deepEqual([p.food,p.gold,p.iron],historical?[14750,9800,10000]:[15000,9750,9750])
  }
  assert.equal(checksum(log),before)
  log.checks[0].hash='0'.repeat(64)
  assert.throws(()=>replay(log,405),/State mismatch at tick 400/)
  log.checks=[]
  assert.equal(replay(log,405).players[0].iron,9750)
})
