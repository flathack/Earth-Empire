import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,step} from '../src/sim.js'
import {assignLane,crossingPoint} from '../src/bridge.js'

function crossing(version) {
  const game=createGame(2)
  if(version!==undefined)game.movement=version
  const groups=[1,-1].map((side,owner)=>Array.from({length:10},(_,i)=>({
    id:game.nextId++,type:i%2?'soldier':'villager',owner,hp:65,maxHp:65,
    x:-side*11+1.25*(i%4-1.5),z:side*14+1.25*(Math.floor(i/4)-1),
    order:null,cooldown:0
  })))
  game.entities=groups.flat()
  const send=owner=>{
    const side=owner?-1:1
    assert.equal(command(game,owner,{type:'move',ids:groups[owner].map(e=>e.id),
      x:side*29,z:-side*26}),null)
  }
  send(0)
  return {game,groups,send}
}

test('version 1 retains the original signed five-lane orders and route after reload',()=>{
  const {game,groups}=crossing(1)
  for(const [i,e] of groups[0].entries()){
    assert.equal(e.order.lane,-(.6+.96*(i%5)))
    assert.ok(!Object.hasOwn(e.order,'wideLane'))
  }
  for(let i=0;i<32;i++)step(game)
  const restored=JSON.parse(JSON.stringify(game))
  for(let i=0;i<220;i++){
    step(game)
    step(restored)
  }
  assert.deepEqual(restored,game)
  assert.ok(groups[0].every(e=>e.order===null))
})

test('version 2 preserves the original ten-wide lane encoding',()=>{
  const {groups}=crossing(2)
  for(const [i,e] of groups[0].entries()){
    assert.equal(e.order.wideLane,.96*(i%10-4.5))
  }
})

test('one-way traffic uses both sides, a simultaneous return order splits the lanes',()=>{
  const {game,groups,send}=crossing()
  assert.equal(game.movement,8)
  assert.ok(groups[0].some(e=>e.order.wideLane>0))
  assert.ok(groups[0].some(e=>e.order.wideLane<0))
  send(1)
  for(const e of game.entities){
    assert.equal(e.order.wideLane,undefined)
    assert.equal(Math.sign(e.order.lane),e.owner?1:-1)
  }
})

test('late opposing traffic preserves committed lanes and every destination across a reload',()=>{
  const {game,groups,send}=crossing()
  for(let i=0;i<100&&!groups[0].some(e=>Math.abs(e.z)<4);i++)step(game)
  const committed=groups[0].filter(e=>Math.abs(e.z)<4)
  const waiting=groups[0].filter(e=>e.z>4.65)
  assert.ok(committed.length&&waiting.length)
  const original=committed.map(e=>e.order.wideLane)
  send(1)
  assert.deepEqual(committed.map(e=>e.order.wideLane),original)
  for(const e of [...waiting,...groups[1]])assert.equal(e.order.wideLane,undefined)
  const targets=game.entities.map(e=>({x:e.order.x,z:e.order.z}))
  const restored=JSON.parse(JSON.stringify(game))
  for(let t=0;t<400&&game.entities.some(e=>e.order);t++){
    step(game)
    step(restored)
    for(const [i,e] of game.entities.entries()){
      assert.ok(Math.abs(e.x)<5||Math.abs(e.z)>=4)
      for(let j=0;j<i;j++){
        const other=game.entities[j]
        assert.ok(Math.hypot(e.x-other.x,e.z-other.z)>=.7)
      }
    }
  }
  assert.deepEqual(restored,game)
  for(const [i,e] of game.entities.entries()){
    assert.equal(e.order,null)
    assert.ok(Math.hypot(e.x-targets[i].x,e.z-targets[i].z)<.011)
  }
})

test('late traffic merges outbound after the midpoint only in version 4',()=>{
  for(const version of [3,4]){
    const {game,groups,send}=crossing(version)
    for(let i=0;i<100&&!groups[0].some(e=>Math.abs(e.z)<4);i++)step(game)
    const unit=groups[0].find(e=>Math.abs(e.z)<4)
    assert.ok(unit)
    send(1)
    const {lane,wideLane}=unit.order
    const exit=version===4?-12:-7
    assert.deepEqual(crossingPoint({...unit,z:1}),{x:wideLane,z:exit})
    assert.deepEqual(crossingPoint({...unit,z:-1}),{x:version===4?lane:wideLane,z:exit})
    assert.equal(crossingPoint({...unit,z:exit}),null)
    if(version===4){
      const nearby={...unit,order:{...unit.order,z:-8}}
      assert.equal(crossingPoint({...nearby,z:-1}).z,-8)
    }else assert.ok(!game.entities.some(e=>e.order.extendedExit))
  }
})

test('only dense one-way columns stagger the exit, preserving it on reload',()=>{
  for(const [version,count,expected] of [[5,200,[-7]],[6,169,[-7]],[6,200,[-8,-7,-6]]]){
    const orders=Array.from({length:count},(_,i)=>{
      const order={x:29,z:-26}
      assignLane(order,i,version,count,26)
      return order
    })
    const restored=JSON.parse(JSON.stringify(orders))
    const exits=restored.map(order=>crossingPoint({x:0,z:0,order}).z)
    assert.deepEqual([...new Set(exits)],expected)
  }
})

test('200 mixed units retain all bridge destinations after saving on entry',()=>{
  const game=createGame(1)
  game.entities=Array.from({length:200},(_,i)=>({
    id:game.nextId++,type:i%2?'soldier':'villager',owner:0,hp:65,maxHp:65,
    x:-29+1.25*(i%15-(i<195?7:2)),z:26+1.25*(Math.floor(i/15)-6.5),order:null,cooldown:0
  }))
  const ids=game.entities.map(e=>e.id)
  assert.equal(command(game,0,{type:'move',ids,x:29,z:-26}),null)
  const goals=game.entities.map(e=>[e.order.x,e.order.z])
  let copy
  for(let i=0;i<280;i++){
    step(game)
    if(copy)step(copy)
    else if(game.entities.some(e=>Math.abs(e.z)<4)){
      assert.ok(game.entities.some(e=>e.order?.laneExit))
      copy=JSON.parse(JSON.stringify(game))
    }
  }
  assert.deepEqual(copy,game)
  for(const [i,e] of game.entities.entries()){
    assert.equal(e.order,null)
    assert.ok(Math.hypot(e.x-goals[i][0],e.z-goals[i][1])<.011)
  }
})
