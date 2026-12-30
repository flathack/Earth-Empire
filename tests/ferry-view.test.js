import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {playerView,updateVision,broadcastViews} from '../src/visibility.js'
import {modelLevel,needsModelRebuild} from '../web/model-key.js'

const sight=cell=>({vision:cell.repeat(10000),known:[]})
const boat=game=>game.entities.find(e=>e.transport)
for(const profile of ['EE','AoC']){
  test(profile+' loaded refits keep course and publish hulls to visible seats only',()=>{
    const game=createGame(3,{profile,startEpoch:13,stock:'deathmatch'})
    const data={game,seats:['a','b','c'],version:1,fog:updateVision(game)}
    data.replay=recordFrom(game,data.fog)
    const send=cmd=>{
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    const run=n=>{for(let i=0;i<n;i++)step(game)}
    send({type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891})
    const ids=[game.entities.at(-1).id]
    run(200)
    send({type:'train',kind:'transport',ids})
    run(100)
    const ship=boat(game)
    send({type:'board',ids:[3],target:ship.id})
    for(let level=1;level<=5;level++){
      send({type:'upgrade',kind:'transport',ids})
      run(135)
      const x=level%2?-40:-12
      send({type:'move',ids:[ship.id],x,z:0})
      run(14)
      const old=boat(playerView(game,0,sight('2')))
      const before=old.x
      assert.equal(modelLevel(old),level-1)
      run(1)
      assert.notEqual(ship.x,before)
      assert.equal(ship.order.x,x)
      assert.equal(ship.passengers[0].id,3)
      const sum=checksum(game),views=broadcastViews(game)
      const enemy=boat(views(1,sight('2')))
      assert.equal(enemy.ferryLevel,level)
      for(const field of ['order','passengers','queue','load'])assert.ok(!(field in enemy))
      assert.equal(views(1,sight('2')).players[0],null)
      assert.equal(boat(views(2,sight('1'))),undefined)
      assert.equal(boat(views(2,sight('0'))),undefined)
      const own=boat(views(0,sight('2')))
      assert.equal(own.passengers[0].id,3)
      assert.equal(own.ferryLevel,level)
      assert.ok(needsModelRebuild({userData:{...old,level:level-1}},own))
      assert.ok(!needsModelRebuild({userData:{...own,level}},own))
      assert.deepEqual(boat(playerView(game,1,sight('2'))),enemy)
      assert.equal(ship.ferryLevel,undefined)
      assert.equal(checksum(game),sum)
      const saved=JSON.parse(JSON.stringify(data))
      checkSave(saved)
      assert.equal(modelLevel(boat(playerView(saved.game,0,sight('2')))),level)
      boat(saved.game).ferryLevel=level
      assert.throws(()=>checkSave(saved),IncompatibleSave)
    }
    const replayed=replay(data.replay,game.tick)
    assert.equal(checksum(replayed),checksum(game))
    assert.equal(boat(playerView(replayed,1,sight('2'))).ferryLevel,5)
  })
}
