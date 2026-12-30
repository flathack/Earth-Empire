import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {recordOrder,replay,checksum} from '../src/replay.js'
import {ferryStats,ferryUpgrade} from '../web/cargo.js'

const tick=(game,n)=>{while(n-->0)step(game)}
function match(profile){
  const game=createGame(2,{profile,startEpoch:13,stock:'deathmatch',civilizations:'custom'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  submit(0,{type:'civilization',choice:{profile,preset:0,version:15,mask:[0,0,15*2**14]}})
  submit(1,{type:'civilization',choice:{profile,preset:0,version:14,mask:[0,0,63*256]}})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  function send(cmd){
    assert.equal(command(room.data.game,0,cmd),null)
    recordOrder(room.data,0,room.data.replay.orders.length+1,cmd)
  }
  send({type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891})
  const dock=room.data.game.entities.at(-1)
  tick(room.data.game,200)
  return {game:room.data.game,data:room.data,send,dock,train:{type:'train',kind:'transport',ids:[dock.id]}}
}

for(const profile of ['EE','AoC']){
  test(profile+' discounted transport orders refund the paid wood and reject altered saves',()=>{
    const {game,data,send,dock,train}=match(profile)
    const p=game.players[0],stock=p.wood
    assert.deepEqual(ferryStats(game,1),{wood:250,ticks:100,hp:120,slots:10,speed:60})
    send(train)
    tick(game,7)
    assert.equal(p.wood,stock-200)
    assert.deepEqual(dock.queue[0],{kind:'transport',total:70,left:63,paid:{wood:200}})
    checkSave(data)
    for(const patch of [{paid:{wood:250}},{paid:{wood:200,gold:1}},{paid:undefined},{total:100},{left:71}]){
      const bad=structuredClone(data)
      Object.assign(bad.game.entities.find(e=>e.id===dock.id).queue[0],patch)
      assert.throws(()=>checkSave(bad),IncompatibleSave)
    }
    send({type:'cancel',kind:'transport',ids:train.ids})
    assert.equal(p.wood,stock)
    step(game)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })

  test(profile+' transport bonuses preserve passengers and movement through five refits and landing',()=>{
    const {game,data,send,train}=match(profile)
    const p=game.players[0]
    send(train)
    tick(game,70)
    const ship=game.entities.at(-1),ids=[ship.id]
    assert.equal(ship.transport,true)
    send({type:'board',ids:[3],target:ship.id})
    for(const [level,[wood,hp,slots,speed]] of [
      [0,150,10,72],[30,250,10,84],[45,450,12,78],
      [90,663,14,84],[110,938,14,84],[155,1150,14,84]
    ].entries()){
      if(level){
        const preview=ferryUpgrade(game,0)
        assert.deepEqual(preview,{wood,ticks:150,hp,slots,speed})
        const stock=p.wood
        send({...train,type:'upgrade'})
        assert.equal(p.wood,stock-wood)
        tick(game,149)
        assert.notEqual(ship.maxHp,hp)
        const restored=JSON.parse(JSON.stringify(data))
        checkSave(restored)
        step(game)
        step(restored.game)
        assert.equal(checksum(restored.game),checksum(game))
      }
      assert.deepEqual(ferryStats(game,0),{wood:200,ticks:70,hp,slots,speed})
      assert.deepEqual([ship.hp,ship.maxHp,ship.passengers[0].id],[hp,hp,3])
      const x=level%2?-15:-40
      send({type:'move',ids,x,z:2})
      const start={x:ship.x,z:ship.z}
      step(game)
      assert.ok(Math.abs(Math.hypot(ship.x-start.x,ship.z-start.z)-speed/200)<1e-8)
      tick(game,90)
      assert.equal(ship.order,null)
    }
    assert.equal(ferryUpgrade(game,0),null)
    send({type:'land',ids,x:-40,z:5})
    const start=ship.x
    step(game)
    assert.equal(ship.x,start-.42)
    tick(game,70)
    assert.equal(ship.passengers.length,0)
    assert.ok(game.entities.some(e=>e.id===3&&e.x===-40&&e.z===5))
    send(train)
    tick(game,70)
    assert.equal(game.entities.at(-1).maxHp,1150)
    checkSave(data)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    ship.hp=ship.maxHp=920
    assert.throws(()=>checkSave(data),IncompatibleSave)
  })
}
