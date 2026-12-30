import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checksum,checkpoint} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {population} from '../web/population.js'
import {boatPoint} from '../web/terrain-rules.js'

function yard(profile,generated=false){
  const game=createGame(2,{profile,startEpoch:14,stock:'deathmatch',
    ...generated?{mapType:'generated',terrainKind:1,mapSize:2,seed:42}:{}})
  const fog=updateVision(game),data={version:1,game,fog,seats:['a','b'],replay:recordFrom(game,fog)}
  let seq=0
  function send(cmd){
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,++seq,cmd)
  }
  function advance(n){
    for(let i=0;i<n;i++){
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
  }
  send({type:'build',ids:[3],kind:'navalYard',...generated?{x:-52.65,z:4.78}:{x:-12.12345,z:4.23891}})
  const site=game.entities.at(-1),order={type:'train',kind:'hunter',ids:[site.id]}
  assert.equal(command(game,0,order),'site')
  advance(350)
  return {game,data,send,advance,site,order}
}

for(const profile of ['EE','AoC'])for(const generated of [false,true]){
  test(profile+' hunters launch, sail and refit with replay on '+(generated?'coast':'river'),()=>{
    const {game,data,send,advance,site,order}=yard(profile,generated)
    const p=game.players[0],stock=[p.wood,p.iron],free=population(game,0).free
    send({...order,type:'trainFive',version:1})
    const count=Math.min(5,free)
    assert.equal(population(game,0).reserved,count)
    for(let i=0;i<count;i++)send({...order,type:'cancel'})
    assert.deepEqual([p.wood,p.iron],stock)
    send(order)
    const upgrade={...order,type:'upgrade'}
    send(upgrade)
    assert.equal(command(game,0,upgrade),'queued')
    assert.equal(population(game,0).reserved,1)
    checkSave(data)
    for(const change of [q=>q[0].paid.wood++,q=>q.push({...q[1]}),q=>q[1].total++]){
      const bad=structuredClone(data)
      change(bad.game.entities.find(e=>e.id===site.id).queue)
      assert.throws(()=>checkSave(bad),IncompatibleSave)
    }
    advance(160)
    const ship=game.entities.at(-1),ids=[ship.id]
    assert.equal(ship.hunter,true)
    assert.equal(ship.hp,1000)
    assert.equal(population(game,0).free,free-1)
    const x=ship.x+([-2,2,-1,1].find(d=>boatPoint(game.settings,ship.x+d,ship.z)))
    send({type:'move',ids,x,z:ship.z})
    advance(1)
    checkSave(data)
    advance(179)
    assert.equal(ship.x,x)
    assert.equal(ship.hunterLevel,1)
    assert.equal(ship.maxHp,1350)
    send(upgrade)
    advance(180)
    assert.equal(ship.maxHp,1900)
    assert.equal(command(game,0,upgrade),'epoch')
    checkSave(data)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    for(const patch of [{hunterLevel:0},{warRaft:true},{passengers:[]},{load:1},{cooldown:13},{order:{type:'gather'}}]){
      const bad=structuredClone(data)
      Object.assign(bad.game.entities.at(-1),patch)
      assert.throws(()=>checkSave(bad),IncompatibleSave)
    }
  })
}

test('legacy yard stays idle, new hunters lose contact and cannot fire through concealment',()=>{
  const {game,order,send,advance}=yard('EE')
  game.submarines=1
  assert.equal(command(game,0,order),'site')
  game.submarines=2
  send(order)
  advance(160)
  const ship=game.entities.at(-1)
  const foe={...ship,owner:1,id:ship.id+1,x:ship.x-4}
  game.entities.push(foe)
  const attack={type:'attack',ids:[ship.id],target:foe.id}
  send(attack)
  assert.equal(command(game,1,{...attack,ids:[foe.id],target:ship.id}),null)
  step(game)
  assert.deepEqual([ship.hp,foe.hp],[870,870])
  foe.x-=6
  step(game)
  assert.equal(ship.order,null)
  assert.equal(foe.order,null)
  assert.equal(command(game,0,attack),'target')
})

test('refit changes only the owner’s hunters and preserves damage, orders and cooldown',()=>{
  const {game,send,advance,order,site}=yard('AoC')
  send(order)
  advance(160)
  const ship=game.entities.at(-1)
  send({...order,type:'upgrade'})
  advance(179)
  ship.hp=500
  ship.cooldown=7
  const other={...ship,owner:1,id:game.nextId++,x:-19}
  game.entities.push(other)
  send({type:'move',ids:[ship.id],x:-16,z:ship.z})
  step(game)
  assert.deepEqual([ship.hp,ship.maxHp,ship.cooldown,ship.order.type],[675,1350,6,'move'])
  assert.deepEqual([other.hp,other.maxHp,other.hunterLevel],[500,1000,0])
  assert.equal(site.queue.length,0)
  assert.equal(command(game,0,{type:'gather',ids:[ship.id],target:game.entities.find(e=>e.type==='fish').id}),'unit')
})
