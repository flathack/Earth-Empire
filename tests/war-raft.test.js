import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checksum,checkpoint} from '../src/replay.js'
import {canTarget,playerView,updateVision} from '../src/visibility.js'
import {population} from '../web/population.js'
import {warRaft} from '../web/navy.js'

for(const profile of ['EE','AoC']){
  test(profile+' two dock queues, pursuit, reload, sinking and deterministic replay',()=>{
    const game=createGame(2,{profile,startEpoch:2,stock:'deathmatch'})
    const data={game,seats:['a','b'],version:1,fog:updateVision(game)}
    data.replay=recordFrom(game,data.fog)
    const send=(owner,cmd)=>{
      assert.equal(command(game,owner,cmd),null)
      recordOrder(data,owner,data.replay.orders.length+1,cmd)
    }
    const run=n=>{
      for(let i=0;i<n;i++){
        step(game)
        data.fog=updateVision(game,data.fog)
        checkpoint(data)
      }
    }
    for(const owner of [0,1]){
      const ids=game.entities.filter(e=>e.owner===owner&&e.type==='villager').map(e=>e.id)
      send(owner,{type:'build',ids,kind:'dock',x:owner?-16.6:-12.12345,z:owner?-4.24:4.23891})
    }
    run(170)
    const docks=game.entities.filter(e=>e.type==='dock')
    const train={type:'train',kind:'warRaft',ids:[docks[0].id]}
    const p=game.players[0],{wood,iron}=p
    send(0,train)
    assert.equal(p.wood,wood-125)
    assert.equal(p.iron,iron-125)
    assert.equal(population(game,0).reserved,1)
    send(0,{...train,type:'cancel'})
    assert.equal(p.wood,wood)
    assert.equal(p.iron,iron)
    send(0,train)
    send(1,{...train,ids:[docks[1].id]})
    run(143)
    checkSave(data)
    const broken=structuredClone(data)
    broken.game.entities.find(e=>e.type==='dock').queue[0].paid.iron++
    assert.throws(()=>checkSave(broken),IncompatibleSave)
    assert.equal(game.entities.filter(e=>e.warRaft).length,0)
    run(1)
    const [ship,enemy]=game.entities.filter(e=>e.warRaft)
    assert.equal(ship.hp,220)
    assert.equal(population(game,0).reserved,0)
    assert.equal(command(game,0,{type:'gather',ids:[ship.id],target:-1}),'unit')
    assert.equal(command(game,0,{type:'move',ids:[ship.id],x:20,z:0}),'water')
    const attack={type:'attack',ids:[ship.id],target:enemy.id}
    assert.ok(canTarget(game,data.fog[0],attack,0))
    assert.equal(command(game,0,{...attack,target:ship.id}),'target')
    assert.equal(command(game,0,{...attack,target:docks[1].id}),'target')
    send(0,attack)
    const {x,z}=ship
    run(1)
    assert.ok(Math.abs(Math.hypot(ship.x-x,ship.z-z)-.375)<1e-8)
    for(let i=0;!ship.shot&&i<20;i++)run(1)
    assert.equal(enemy.hp,208)
    assert.equal(ship.cooldown,6)
    const contact=playerView(game,1,data.fog[1]).entities.find(e=>e.id===ship.id)
    assert.equal(contact.warRaft,true)
    assert.equal(contact.order,undefined)
    assert.equal(contact.cooldown,undefined)
    assert.equal(contact.shot.target,enemy.id)
    checkSave(data)
    const saved=JSON.parse(JSON.stringify(data))
    checkSave(saved)
    const bad=structuredClone(saved)
    bad.game.entities.find(e=>e.warRaft).cooldown=7
    assert.throws(()=>checkSave(bad),IncompatibleSave)
    run(5)
    assert.equal(ship.cooldown,1)
    assert.ok(enemy.hp>=208)
    run(135)
    assert.ok(!game.entities.includes(enemy))
    assert.equal(ship.order,null)
    while(saved.game.tick<game.tick){
      step(saved.game)
      saved.fog=updateVision(saved.game,saved.fog)
    }
    assert.equal(checksum(saved.game),checksum(game))
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })
}
test('legacy saves cannot train rafts or change revision mid-replay',()=>{
  const game=createGame()
  delete game.navy
  const data={game,seats:['a','b'],version:1,fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  checkSave(data)
  assert.equal(command(game,0,{type:'train',ids:[1],kind:'warRaft'}),'invalid')
  game.navy=1
  assert.throws(()=>checkSave(data),IncompatibleSave)
  assert.equal(warRaft.epoch,2)
  game.players[0].epoch=1
  assert.equal(command(game,0,{type:'train',ids:[1],kind:'warRaft'}),'epoch')
})

test('alliance and vision changes interrupt pursuit without exposing the target',()=>{
  const game=createGame(3)
  const boat=(owner,x)=>({type:'boat',id:game.nextId++,owner,x,z:0,hp:220,maxHp:220,warRaft:true,cooldown:0,order:null})
  const raft=boat(0,-39),enemy=boat(1,-42)
  game.entities.push(raft,enemy)
  const attack={type:'attack',ids:[raft.id],target:enemy.id}
  const fog=updateVision(game)
  assert.ok(canTarget(game,fog[0],attack,0))
  assert.equal(command(game,0,attack),null)
  game.teams=[0,0,2]
  step(game)
  assert.equal(enemy.hp,220)
  assert.equal(raft.order,null)
  assert.equal(command(game,0,attack),'target')
  game.teams=[0,1,2]
  assert.equal(command(game,0,attack),null)
  enemy.x=-48
  const next=updateVision(game,fog)
  assert.equal(raft.order,null)
  assert.ok(!canTarget(game,next[0],attack,0))
  assert.ok(!playerView(game,0,next[0]).entities.some(e=>e.id===enemy.id))
})

test('war raft sinks a loaded ferry, cannot board, and cannot mix attacks with fishing boats',()=>{
  const game=createGame()
  const raft={type:'boat',id:game.nextId++,owner:0,x:32,z:0,hp:220,maxHp:220,warRaft:true,cooldown:0,order:null}
  const passenger=game.entities.find(e=>e.owner===1&&e.type==='villager')
  const ferry={type:'boat',id:game.nextId++,owner:1,x:34,z:0,hp:11,maxHp:120,transport:true,passengers:[passenger],order:null}
  const fishing={type:'boat',id:game.nextId++,owner:0,x:31,z:0,hp:100,maxHp:100,order:null}
  game.entities=game.entities.filter(e=>e!==passenger)
  game.entities.push(raft,ferry,fishing)
  const before=population(game,1).active
  const attack={type:'attack',ids:[raft.id],target:ferry.id}
  assert.equal(command(game,0,{...attack,ids:[raft.id,fishing.id]}),'unit')
  assert.equal(command(game,0,{...attack,type:'board'}),'unit')
  assert.equal(command(game,0,attack),null)
  step(game)
  assert.ok(!game.entities.includes(ferry))
  assert.equal(population(game,1).active,before-2)
})
