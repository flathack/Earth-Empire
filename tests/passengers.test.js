import test from 'node:test'
import assert from 'node:assert/strict'
import {board,disembark} from '../src/transport.js'

// Direct transfer calls isolate the error precedence of the server at 74074b6
// from the ownership and selection checks that precede it in command().
function fixture(tower=false){
  const first={id:1,type:'villager',owner:0,x:-21,z:5,hp:31,load:7,resource:'wood',
    order:{type:'move',x:-25,z:5},cover:2,shot:1,cooldown:6}
  const last={id:2,type:'soldier',owner:0,x:-19,z:5,hp:42,unit:'clubman',order:null}
  const carrier={id:3,owner:0,x:-20,hp:120,order:null,passengers:[],facing:-1,
    ...tower?{type:'soldier',unit:'siege-tower',z:5}:{type:'boat',transport:true,z:2}}
  const game={settings:{profile:'AoC'},players:[{},{}],siege:5,transport:5,entities:[first,carrier,last]}
  return {game,carrier,first,last}
}

function denied(game,error,action){
  const before=structuredClone(game)
  assert.equal(action(),error)
  assert.deepEqual(game,before)
}

test('loaded towers and afflictions have priority over a foreign ferry target',()=>{
  const {game,carrier,first,last}=fixture()
  carrier.owner=1
  Object.assign(last,{unit:'siege-tower',passengers:[{...first,id:4}]})
  const send=()=>board(game,[first,last],carrier)
  first.affliction={left:5}
  denied(game,'afflicted',send)
  delete first.affliction
  denied(game,'hold',send)
  last.passengers=[]
  denied(game,'target',send)
})

test('tower checks owner, availability and class before the first distant passenger',()=>{
  const {game,carrier,first,last}=fixture(true)
  first.x=-24
  last.unit='horseman'
  carrier.owner=1
  carrier.order={type:'move',x:-25,z:5}
  const send=()=>board(game,[first,last],carrier)
  denied(game,'target',send)
  carrier.owner=0
  denied(game,'hold',send)
  carrier.order=null
  denied(game,'unit',send)
  last.unit='clubman'
  denied(game,'towerReach',send)
})

test('two-slot passengers take precedence over beach distance only when they exceed capacity',()=>{
  const {game,carrier,first,last}=fixture()
  carrier.passengers=Array.from({length:8},(_,i)=>({...first,id:4+i,order:null}))
  last.unit='horseman'
  last.z=-5
  const send=()=>board(game,[first,last],carrier)
  denied(game,'hold',send)
  carrier.passengers.pop()
  denied(game,'beach',send)
  last.z=5
  assert.equal(send(),null)
  assert.deepEqual(carrier.passengers.map(u=>u.id),[4,5,6,7,8,9,10,1,2])
})

for(const tower of [true,false])test((tower?'tower':'ferry')+' preserves selection order, identity and carried goods across a failed exit',()=>{
  const {game,carrier,first,last}=fixture(tower)
  assert.equal(board(game,[last,first],carrier),null)
  assert.deepEqual(game.entities,[carrier])
  assert.deepEqual(carrier.passengers,[last,first])
  assert.equal(first.order,null)
  assert.ok(!('cover' in first||'shot' in first))
  const exit={x:-20.125,z:7.8}
  const unload=()=>disembark(game,[carrier],exit)
  carrier.order={type:'move',x:-24,z:carrier.z}
  denied(game,'hold',unload)
  carrier.order=null
  const blocker={id:5,type:'town',hp:100,owner:1,...exit}
  game.entities.push(blocker)
  denied(game,tower?'towerReach':'beach',unload)
  game.entities.pop()
  assert.equal(unload(),null)
  assert.deepEqual(carrier.passengers,[])
  assert.equal(game.entities[1],last)
  assert.equal(game.entities[2],first)
  assert.deepEqual([last.x,last.z],[exit.x,exit.z])
  assert.deepEqual([first.hp,first.resource,first.load,first.cooldown],[31,'wood',7,6])
  assert.equal(carrier.facing,tower?Math.atan2(exit.x-carrier.x,exit.z-carrier.z):-1)
  denied(game,'hold',unload)
})

test('legacy holds count four passengers by head, later revisions charge cavalry twice',()=>{
  for(const revision of [1,2,3,4,5,6]){
    const {game,carrier,first,last}=fixture()
    game.transport=revision
    last.unit='horseman'
    const full=revision<=2?4:10
    carrier.passengers=Array.from({length:full-2},(_,i)=>({...first,id:4+i,order:null}))
    const send=()=>board(game,[first,last],carrier)
    if(revision>=3){
      denied(game,'hold',send)
      carrier.passengers.pop()
    }
    assert.equal(send(),null)
    assert.equal(carrier.passengers.length,revision<=2?4:9)
    assert.deepEqual(game.entities,[carrier])
  }
})
