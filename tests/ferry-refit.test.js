import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {ferryStats,ferryUpgrade} from '../web/cargo.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {landingPlaces} from '../web/landing.js'
import {updateVision} from '../src/visibility.js'

for(const profile of ['EE','AoC']){
  test(profile+' five dock upgrades preserve loaded boats, orders, new builds and replay',()=>{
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
    const train={type:'train',kind:'transport',ids}
    const upgrade={...train,type:'upgrade'}
    send(train)
    run(100)
    const boat=game.entities.at(-1)
    send({type:'board',target:boat.id,ids:[3]})
    send({type:'move',ids:[boat.id],x:-40,z:-2})
    const original=p.wood
    send(upgrade)
    send({type:'cancel',kind:'ferryRefit',ids})
    assert.equal(p.wood,original)
    for(const [wood,hp,slots] of [[30,200,10],[45,360,12],[90,530,14],[110,750,14],[155,920,14]]){
      const before=p.wood
      send(upgrade)
      assert.equal(p.wood,before-wood)
      assert.equal(command(game,0,upgrade),'queued')
      run(149)
      assert.notEqual(boat.maxHp,hp)
      checkSave(data)
      const corrupt=structuredClone(data)
      corrupt.game.entities.find(e=>e.id===dock.id).queue[0].paid.wood++
      assert.throws(()=>checkSave(corrupt),IncompatibleSave)
      run(1)
      assert.equal(boat.maxHp,hp)
      assert.equal(boat.passengers[0].id,3)
      assert.equal(ferryStats(game,0).slots,slots)
    }
    assert.equal(command(game,0,upgrade),'epoch')
    send(train)
    run(100)
    assert.equal(game.entities.at(-1).maxHp,920)
    checkSave(data)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })

  test(profile+' epoch gates and all fourteen passengers land together',()=>{
    const game=createGame(2,{profile,startEpoch:13,stock:'deathmatch'})
    const p=game.players[0]
    for(const [level,epoch] of [3,4,8,10,13].entries()){
      p.ferryLevel=level
      p.epoch=epoch-1
      assert.equal(ferryUpgrade(game,0),null)
      p.epoch++
      assert.ok(ferryUpgrade(game,0))
    }
    p.ferryLevel=5
    const boat={id:game.nextId++,type:'boat',owner:0,x:-24,z:2,transport:true,passengers:[],hp:920,maxHp:920,order:null}
    const worker=game.entities.find(e=>e.id===3)
    const crew=Array.from({length:15},(_,i)=>({...worker,id:game.nextId++,x:-27+i%8*.85,z:5+Math.floor(i/8),order:null}))
    game.entities.push(boat,...crew)
    const board=party=>command(game,0,{type:'board',target:boat.id,ids:party.map(e=>e.id)})
    assert.equal(board(crew),'hold')
    assert.equal(board(crew.slice(0,14)),null)
    const data={game,seats:['a','b'],version:1}
    checkSave(data)
    p.ferryLevel=6
    assert.throws(()=>checkSave(data),IncompatibleSave)
    p.ferryLevel=5
    const point={x:-24.125,z:5}
    const places=landingPlaces(game,boat,point)
    assert.equal(places.length,14)
    assert.deepEqual(places[0],point)
    for(const [i,a] of places.entries())for(const b of places.slice(i+1))
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.84)
    assert.equal(command(game,0,{type:'land',ids:[boat.id],...point}),null)
    assert.deepEqual(game.entities.slice(-14).map(({x,z})=>({x,z})),places)
    assert.equal(boat.passengers.length,0)
  })
}

for(const profile of ['EE','AoC'])for(const revision of [4,5]){
  test(profile+' transport '+revision+' uses completed hull speed for sailing and automatic approach',()=>{
    for(const [level,speed] of [.30,.35,.325,.35,.35,.35].entries()){
      const game=createGame(2,{profile,startEpoch:13,stock:'deathmatch'})
      game.transport=revision
      if(level)game.players[0].ferryLevel=level
      const {hp}=ferryStats(game,0)
      const boat={id:game.nextId++,type:'boat',owner:0,x:-24,z:2,transport:true,passengers:[],hp,maxHp:hp,order:null}
      const worker=game.entities.find(e=>e.id===3)
      Object.assign(worker,{x:-24,z:5})
      game.entities.push(boat)
      const ids=[boat.id]
      const data={game,seats:['a','b'],version:1,fog:updateVision(game)}
      data.replay=recordFrom(game,data.fog)
      const send=cmd=>{
        assert.equal(command(game,0,cmd),null)
        recordOrder(data,0,data.replay.orders.length+1,cmd)
      }
      send({type:'board',ids:[worker.id],target:boat.id})
      send({type:'move',ids,x:-46,z:2})
      const dx=revision===4?.325:speed
      step(game)
      assert.equal(boat.x,-24-dx)
      send({type:'stop',ids})
      send({type:'land',ids,x:-40,z:5})
      const before=boat.x
      step(game)
      assert.equal(boat.x,before-dx)
      const restored=JSON.parse(JSON.stringify(data))
      checkSave(restored)
      for(let i=0;i<60;i++){
        step(game)
        step(restored.game)
      }
      assert.equal(boat.passengers.length,0)
      assert.equal(checksum(game),checksum(restored.game))
      assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
    }
  })
}
