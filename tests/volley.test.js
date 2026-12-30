import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {recordFrom,recordOrder,checkpoint,replay,checksum} from '../src/replay.js'
import {encodeMatch,checkSave} from '../src/saves.js'

function duel(profile,reverse=false,mirror=false,type='soldier'){
  const game=createGame(2,{profile,startEpoch:3})
  const units=[0,1].map(owner=>Object.assign(game.entities.find(e=>e.type===type&&e.owner===owner),
    {x:-15+(mirror?1-owner:owner),z:10,hp:1}))
  game.entities=reverse?[...units].reverse():[...units]
  return {game,units}
}

function resolve(game,units,reverse=false){
  const data={game,version:1,seats:['a','b'],fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  for(const u of reverse?[...units].reverse():units){
    const cmd={type:'attack',ids:[u.id],target:units[1-u.owner].id}
    assert.equal(command(game,u.owner,cmd),null)
    recordOrder(data,u.owner,1,cmd)
  }
  do{
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
  }while(game.tick<100&&game.winner===null&&game.entities.length)
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,game.tick)),checksum(game))
  return saved
}

for(const profile of ['EE','AoC']){
  test(profile+' mirrored fighters trade lethal blows regardless of command and entity order',()=>{
    for(const reverse of [false,true])for(const mirror of [false,true])for(const order of [false,true]){
      for(const type of ['soldier','villager']){
        const {game,units}=duel(profile,reverse,mirror,type)
        resolve(game,units,order)
        assert.deepEqual([game.tick,game.winner,game.entities.length],[1,-1,0])
        step(game)
        assert.equal(game.tick,1)
      }
    }
  })
  test(profile+' full strength duel ends together, a late weapon does not fire',()=>{
    for(const reverse of [false,true]){
      const {game,units}=duel(profile,reverse)
      for(const u of units)u.hp=u.maxHp
      resolve(game,units)
      assert.equal(game.winner,-1)
      assert.ok(game.tick>1)
      const late=duel(profile,reverse)
      late.units[0].cooldown=2
      resolve(late.game,late.units)
      assert.equal(late.game.winner,1)
      assert.equal(late.units[1].hp,1)
    }
  })
  test(profile+' old saves retain ordered combat and reject injected volley revisions',()=>{
    for(const reverse of [false,true]){
      const {game,units}=duel(profile,reverse)
      delete game.volley
      const saved=resolve(game,units)
      assert.equal(game.winner,reverse?1:0)
      saved.version=1
      delete saved.format
      checkSave(saved)
      saved.game.volley=1
      assert.throws(()=>checkSave(saved),{message:/Trefferversion/})
      saved.replay.initial.game.volley=1
      saved.game.winner=-1
      assert.throws(()=>checkSave(saved),{message:/Unentschieden/})
    }
  })
  test(profile+' simultaneous casualties do not end a game with surviving camps',()=>{
    const game=createGame(2,{profile,startEpoch:3})
    const units=[0,1].map(owner=>Object.assign(game.entities.find(e=>e.type==='soldier'&&e.owner===owner),
      {x:-15+owner,z:10,hp:1}))
    for(const u of units)u.order={type:'attack',target:units[1-u.owner].id}
    step(game)
    assert.ok(units.every(u=>u.hp===0))
    assert.equal(game.winner,null)
  })
}

test('two hits add up before retaliation and an idle survivor waits for the next tick',()=>{
  for(const reversed of [false,true])for(const hp of [30,31]){
    const game=createGame(2,{profile:'EE',startEpoch:3})
    const attackers=game.entities.filter(e=>e.type==='soldier'&&e.owner===0)
    const target=game.entities.find(e=>e.type==='soldier'&&e.owner===1)
    Object.assign(target,{x:-15,z:10,hp})
    attackers.forEach((unit,i)=>Object.assign(unit,{x:-15+(i?1:-1),z:10,order:{type:'attack',target:target.id}}))
    if(reversed)game.entities.reverse()
    step(game)
    assert.equal(target.hp,hp-30)
    assert.ok(attackers.every(e=>e.hp===e.maxHp))
    if(target.hp){
      assert.equal(target.order.type,'attack')
      step(game)
      assert.equal(attackers.filter(e=>e.hp<e.maxHp).length,1)
    }
  }
})
