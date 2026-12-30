import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {frigates} from '../web/navy.js'

const tick=(game,n)=>{while(n-->0)step(game)}
function match(profile){
  const game=createGame(2,{profile,startEpoch:13,stock:'deathmatch',civilizations:'custom'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  submit(0,{type:'civilization',choice:{profile,preset:0,version:14,mask:[0,0,63*256]}})
  submit(1,{type:'civilization',choice:{profile,preset:0,version:1,mask:1}})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  function send(cmd,owner=0){
    assert.equal(command(room.data.game,owner,cmd),null)
    recordOrder(room.data,owner,room.data.replay.orders.length+1,cmd)
  }
  return {data:room.data,game:room.data.game,send}
}

for(const profile of ['EE','AoC']){
  test(profile+' frigate discounts survive refunds, queue, all ten refits and restart',()=>{
    const {game,data,send}=match(profile)
    const p=game.players[0],stock=()=>[p.wood,p.iron]
    send({type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891})
    const dock=game.entities.at(-1),ids=[dock.id]
    tick(game,200)
    const train={type:'train',kind:'warRaft',ids}
    const before=stock()
    send(train)
    assert.deepEqual(stock(),before.map(n=>n-100))
    assert.equal(dock.queue[0].total,101)
    tick(game,10)
    checkSave(data)
    for(const key of ['wood','iron','total']){
      const bad=structuredClone(data)
      const job=bad.game.entities.find(e=>e.id===dock.id).queue[0]
      if(key==='total')job.total=144
      else job.paid[key]=125
      assert.throws(()=>checkSave(bad),IncompatibleSave)
    }
    send({type:'cancel',kind:'warRaft',ids})
    assert.deepEqual(stock(),before)
    send(train)
    tick(game,101)
    const ship=game.entities.at(-1)
    assert.deepEqual([ship.warRaft,ship.hp,ship.maxHp],[true,275,275])
    send({type:'move',ids:[ship.id],x:-40,z:0})
    for(const [rank,hull] of frigates.entries()){
      if(!rank)continue
      const prior=stock()
      send({...train,type:'upgrade'})
      assert.deepEqual(stock(),prior.map(n=>n-hull.upgrade.price.wood))
      assert.equal(dock.queue[0].total,180)
      if(rank===1)send(train)
      tick(game,179)
      checkSave(data)
      const saved=JSON.parse(JSON.stringify(data))
      checkSave(saved)
      const duration=rank===1?102:1
      tick(game,duration)
      tick(saved.game,duration)
      assert.equal(checksum(saved.game),checksum(game))
      const fleet=game.entities.filter(e=>e.warRaft)
      assert.equal(fleet.length,2)
      const hp=Math.round(hull.hp*1.25)
      for(const unit of fleet)assert.deepEqual([unit.frigateLevel,unit.maxHp,unit.hp],[rank,hp,hp])
      checkSave(data)
    }
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    ship.maxHp=frigates.at(-1).hp
    ship.hp=ship.maxHp
    assert.throws(()=>checkSave(data),IncompatibleSave)
  })

  test(profile+' boosted frigates hit at fractional range and sail faster on every hull',()=>{
    for(const [level,hull] of frigates.entries()){
      const {game,data,send}=match(profile)
      if(level)game.players[0].frigateLevel=level
      const vessel=(owner,x,hp)=>({id:game.nextId++,type:'boat',owner,x,z:0,warRaft:true,hp,maxHp:hp,cooldown:0})
      const ship=vessel(0,20,Math.round(hull.hp*1.25))
      if(level)ship.frigateLevel=level
      const target=vessel(1,20+hull.range*1.2-.001,220)
      game.entities.push(ship,target)
      data.fog=updateVision(game)
      data.replay=recordFrom(game,data.fog)
      send({type:'attack',ids:[ship.id],target:target.id})
      send({type:'attack',ids:[target.id],target:ship.id},1)
      const x=target.x
      step(game)
      assert.equal(ship.x,20)
      assert.equal(ship.cooldown,hull.reload)
      assert.equal(target.hp,220-Math.round(hull.attack*1.2))
      assert.equal(target.x,x-.375)
      send({type:'move',ids:[ship.id],x:10,z:0})
      step(game)
      assert.ok(Math.abs(20-ship.x-Math.round(hull.speed*1.2)/200)<1e-10)
      checkSave(data)
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    }
  })
}
