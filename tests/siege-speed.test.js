import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {catalogue} from '../web/army.js'
import {checkSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'

for(const profile of ['EE','AoC']){
  function walk(type,revision,buyer){
    const game=createGame(2,{profile,startEpoch:type.from,stock:'deathmatch'})
    game.siege=revision
    const machine=game.entities.find(e=>e.id===7)
    Object.assign(machine,{unit:type.id,hp:type.hp,maxHp:type.hp,x:-31,z:15})
    if(type.gear==="siege-tower")machine.passengers=[]
    let fog=updateVision(game)
    const data={game,replay:recordFrom(game,fog)}
    function send(order){
      assert.equal(command(game,0,order),null)
      recordOrder(data,0,1,order)
    }
    function advance(){step(game);fog=updateVision(game,fog)}
    if(buyer){
      send({type:'attribute',ids:[buyer],kind:'speed'})
      for(let i=0;i<50;i++)advance()
    }
    send({type:'move',ids:[7],x:-26,z:15})
    advance()
    checkSave({game,version:1,seats:['a','b']})
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    return machine.x+31
  }
  test(profile+' first movement uses each machine speed from siege v4',()=>{
    for(const type of catalogue(profile).siege){
      assert.ok(Math.abs(walk(type,5)-type.speed)<1e-8,type.id)
      if(type.gear==="siege-tower")continue
      assert.ok(Math.abs(walk(type,4)-type.speed)<1e-8,type.id)
      assert.ok(Math.abs(walk(type,3)-.45)<1e-8,type.id)
    }
  })
  test(profile+' ram speed remains stable after unrelated training and accepts paid acceleration',()=>{
    const ram=catalogue(profile).siege.find(t=>t.id==='ram')
    for(const v of [1,2])assert.ok(Math.abs(walk(ram,v)-.45)<1e-8)
    assert.ok(Math.abs(walk(ram,3,8)-ram.speed)<1e-8)
    assert.ok(Math.abs(walk(ram,4,8)-ram.speed)<1e-8)
    assert.ok(Math.abs(walk(ram,4,7)-ram.speed*1.1)<1e-8)
  })
}
