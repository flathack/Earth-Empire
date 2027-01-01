import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,step} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checksum,checkpoint} from '../src/replay.js'
import {canTurnSite,siteYaw,runwaySite} from '../web/construction.js'
import {fortFacing} from '../web/fort-orientation.js'

test('keyboard rotation keeps free coordinates, contacts and replays across completion',()=>{
  const game=createGame(2,{profile:'AoC',startEpoch:3})
  const fog=updateVision(game)
  const data={version:1,game,fog,seats:['a','b'],replay:recordFrom(game,fog)}
  const cmd={type:'build',ids:[3],kind:'house',x:-17.123,z:10.456,siteTurn:23}
  const before=checksum(game)
  for(const siteTurn of [null,0,-1,24,1.5,'1',{},NaN])assert.ok(command(game,0,{...cmd,siteTurn}))
  for(const kind of ['dock','navalYard','airfield'])assert.ok(command(game,0,{...cmd,kind}))
  assert.equal(checksum(game),before)
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  const house=game.entities.at(-1)
  for(let i=1;i<=180;i++){
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
    if(i!==25&&i!==180)continue
    const {payload,format}=encodeMatch(data)
    const saved=JSON.parse(JSON.stringify({...payload,format}))
    checkSave(saved)
    const site=saved.game.entities.find(e=>e.id===house.id)
    assert.equal(site.buildLeft>0,i===25)
    assert.deepEqual([site.x,site.z,site.siteTurn],[cmd.x,cmd.z,23])
    assert.equal(checksum(replay(saved.replay,game.tick)),checksum(game))
    site.siteTurn=24
    assert.throws(()=>checkSave(saved),IncompatibleSave)
    site.siteTurn=23
    saved.replay.orders[0].cmd.siteTurn=-1
    assert.throws(()=>checkSave(saved),IncompatibleSave)
  }
  const scout=game.entities.find(e=>e.owner===1&&e.type==='villager')
  Object.assign(scout,{x:house.x+3,z:house.z})
  const observed=playerView(game,1,updateVision(game,data.fog)[1])
  assert.equal(observed.entities.find(e=>e.id===house.id).siteTurn,23)
})

test('runway drag, shore alignment and wall connections retain priority',()=>{
  const p={x:-3.7,z:9.1}
  assert.deepEqual(runwaySite(p,p,0),p)
  assert.equal(runwaySite(p,p,1).runway.yaw,Math.PI/12)
  assert.equal(runwaySite(p,p,23).runway.yaw,-Math.PI/12)
  assert.equal(runwaySite(p,{x:p.x,z:20},1).runway.yaw,-Math.PI/2)
  assert.equal(canTurnSite('dock'),false)
  assert.equal(canTurnSite('navalYard'),false)
  assert.equal(fortFacing('wall',p,[],siteYaw(3)),Math.PI/4)
  assert.equal(fortFacing('wall',p,[{type:'wall',x:p.x+2,z:p.z}],siteYaw(3)),0)
})
