import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {playerView,updateVision,seesContact} from '../src/visibility.js'
import {frigates} from '../web/navy.js'
import {modelLevel,needsModelRebuild} from '../web/model-key.js'
import {refitFleet,validNavy} from '../src/navy.js'
import {damage} from '../src/damage.js'

for(const profile of ['EE','AoC']){
  test(profile+' frigate queue, costs, fleet changes, refit saves and replay',()=>{
    const game=createGame(2,{profile,startEpoch:13,stock:'deathmatch'})
    const p=game.players[0]
    const data={game,seats:['a','b'],version:1,fog:updateVision(game)}
    data.replay=recordFrom(game,data.fog)
    const send=cmd=>{
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    const run=n=>{for(let i=0;i<n;i++)step(game)}
    send({type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891})
    const dock=game.entities.at(-1),ids=[dock.id]
    run(200)
    const train={type:'train',kind:'warRaft',ids},upgrade={...train,type:'upgrade'}
    send(train)
    run(144)
    const boat=game.entities.at(-1)
    send({type:"move",ids:[boat.id],x:-40,z:0})
    const {wood,iron}=p
    send(upgrade)
    send({type:'cancel',kind:'frigateRefit',ids})
    assert.deepEqual([p.wood,p.iron],[wood,iron])
    for(const [i,cost] of [20,25,35,40,45,55,60,65,75,85].entries()){
      const {wood,iron}=p
      send(upgrade)
      assert.deepEqual([p.wood,p.iron],[wood-cost,iron-cost])
      assert.equal(command(game,0,upgrade),'queued')
      if(!i)send(train)
      run(179)
      assert.equal(boat.frigateLevel??0,i)
      checkSave(data)
      const corrupt=structuredClone(data)
      corrupt.game.entities.find(e=>e.id===dock.id).queue[0].paid.iron++
      assert.throws(()=>checkSave(corrupt),IncompatibleSave)
      run(1)
      if(!i)run(144)
      const ships=game.entities.filter(e=>e.warRaft)
      assert.equal(ships.length,2)
      for(const ship of ships){
        assert.equal(ship.frigateLevel,i+1)
        assert.equal(ship.hp,frigates[i+1].hp)
      }
      checkSave(data)
    }
    assert.equal(command(game,0,upgrade),'epoch')
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    boat.frigateLevel=9
    assert.throws(()=>checkSave(data),IncompatibleSave)
  })

  test(profile+' wounded ship retains target and pending reload, opponent sees only hull',()=>{
    const game=createGame(2,{profile,startEpoch:3})
    const ship=owner=>({id:game.nextId++,type:'boat',owner,x:32+owner*2,z:0,warRaft:true,hp:220,maxHp:220,cooldown:0})
    const a=ship(0),b=ship(1)
    game.entities.push(a,b)
    assert.equal(command(game,0,{type:'attack',ids:[a.id],target:b.id}),null)
    step(game)
    a.hp=110
    const old={userData:{...a,level:modelLevel(a)}}
    refitFleet(game,0)
    assert.ok(needsModelRebuild(old,a))
    assert.equal(a.hp,120)
    assert.equal(a.order.target,b.id)
    assert.equal(a.cooldown,6)
    assert.ok(validNavy(game))
    const contact=playerView(game,1,updateVision(game)[1]).entities.find(e=>e.id===a.id)
    assert.equal(contact.frigateLevel,1)
    assert.equal(contact.cooldown,undefined)
    assert.equal(contact.order,undefined)
    for(let i=0;i<5;i++)step(game)
    assert.equal(b.hp,208)
    step(game)
    assert.equal(b.hp,193)
    assert.equal(a.cooldown,4)
    for(const attacker of frigates){
      for(const target of [...frigates,{object:108}]){
        assert.equal(damage(profile,attacker.object,target.object),attacker.attack)
      }
    }
    game.navy=1
    assert.ok(!validNavy(game))
  })
}
test('frigate sight can shrink on refit, legacy fleets stay at level zero',()=>{
  const game=createGame(2,{profile:'EE',startEpoch:13})
  const observer={type:'boat',warRaft:true,x:0,z:0,frigateLevel:4}
  const target={x:10,z:0}
  assert.ok(seesContact(observer,target,0,game.settings))
  observer.frigateLevel++
  assert.ok(!seesContact(observer,target,0,game.settings))
  game.navy=1
  assert.ok(validNavy(game))
  game.players[0].frigateLevel=1
  assert.ok(!validNavy(game))
})
