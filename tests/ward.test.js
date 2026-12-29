import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {protectedByUniversity,wardLevel} from '../web/research.js'

function run(game,n){while(n-->0)step(game)}
function setup(profile,startEpoch){
  const game=createGame(2,{profile,startEpoch,stock:'deathmatch'})
  const worker=game.entities.find(e=>e.owner===0&&e.type==='villager')
  assert.equal(command(game,0,{type:'build',ids:[worker.id],kind:'university',x:-10.125,z:8.25}),null)
  run(game,200)
  const site=game.entities.find(e=>e.type==='university')
  assert.equal(site.buildLeft,0)
  return {game,site}
}
for(const profile of ['EE','AoC'])for(const [i,[epoch,kind,wood,iron]] of [
  [4,'philosophy',125,25],[6,'lawSchools',150,50],[8,'scientificMethod',175,75],
  [10,'civilLiberty',200,100],[13,'digitalLibrary',200,125],
].entries())test(profile+' ward at '+epoch+' covers the boundary only after completion',()=>{
  const {game,site}=setup(profile,epoch)
  const p=game.players[0],stock=[p.wood,p.iron]
  const target={type:'soldier',owner:0,x:site.x+9+i,z:site.z,hp:1}
  const fog=updateVision(game),data={version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
  const cmd={type:'research',ids:[site.id],kind}
  assert.equal(wardLevel(p),i)
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  assert.equal(command(game,0,cmd),'queued')
  run(game,79)
  assert.equal(protectedByUniversity(game,target),false)
  const restored=JSON.parse(JSON.stringify(data))
  checkSave(restored)
  step(game)
  step(restored.game)
  assert.equal(checksum(game),checksum(restored.game))
  assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  assert.deepEqual([p.wood+wood,p.iron+iron],stock)
  assert.equal(wardLevel(p),i+1)
  assert.equal(protectedByUniversity(game,target),true)
  assert.equal(protectedByUniversity(playerView(game,0,updateVision(game)[0]),target),true)
  assert.equal(protectedByUniversity(game,{...target,z:target.z+.001}),false)
  assert.equal(protectedByUniversity(game,{...target,owner:1}),false)
  site.hp=0
  assert.equal(protectedByUniversity(game,target),false)
  const other={...site,id:game.nextId++,hp:100,buildLeft:1}
  game.entities.push(other)
  assert.equal(protectedByUniversity(game,target),false)
  other.buildLeft=0
  assert.equal(protectedByUniversity(game,target),true)
})

test('legacy saves cannot purchase or inject ward technology',()=>{
  const {game,site}=setup('EE',4)
  delete game.ward
  const data={version:1,seats:['a','b'],game}
  checkSave(data)
  assert.equal(command(game,0,{type:'research',ids:[site.id],kind:'philosophy'}),'invalid')
  game.players[0].tech.push('philosophy')
  assert.throws(()=>checkSave(data),IncompatibleSave)
  game.ward=2
  assert.throws(()=>checkSave(data),/Schutzradiusversion/)
})
