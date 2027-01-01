import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,step,hostile} from '../src/sim.js'
import {resolveVolley} from '../src/volley.js'
import {checksum} from '../src/replay.js'
import {kernel} from '../web/kernel.js'

// Captured on d3a4b72. 512 groups of four. Two soldiers hit an idle
// defender while a third strikes the first attacker, killing every other one.
const hashes=[
  [
    'aff564c1ef91b9146731aa701f170c53d5f65a9eeeae244823d65077064827b4',
    '10442baef2678ccecbfbaab5f98662679dc67c4820620962c42e8709ca76a873',
    'b4a310860449dd60b60df6039dc9f17e7e76cdf2266162cfe70726f562d69abc'
  ],[
    '3abe1d64d8bfafc13ca6369341699d2a83632bab892467898296cc29028b31ab',
    '434dfee0251f609e3dfa0f44795ff442a42aa07b1a981187280d896ed1184dbe',
    'd1040ac6fc95aa76a0512ed914c6844a5033ac67d5b132bd72632d7c10586cbd'
  ]
]

for(const profile of ['EE','AoC'])for(const reverse of [false,true]){
  test(profile+' 2048 soldiers match pre-port combat, reversed='+reverse,()=>{
    const game=createGame(8,{profile,startEpoch:3})
    const base=game.entities.find(e=>e.type==='soldier')
    game.entities=[]
    for(let g=0;g<512;g++){
      const x=-47+3*(g%32),z=-43+5*Math.floor(g/32)+(g>=256?10:0)
      const start=1000+4*g
      for(let j=0;j<4;j++)game.entities.push({...base,id:start+j,owner:(4*g+j)%8,
        x:x+[-1,0,1,-1][j],z:z+(j===3?1:0),hp:j===0&&g%2===0?15:base.hp,
        order:j===1?null:{type:'attack',target:start+(j===3?0:1)}})
    }
    game.nextId=3048
    if(reverse)game.entities.reverse()
    for(const hash of hashes[Number(reverse)]){
      step(game)
      assert.equal(game.entities.length,1792)
      const result=game.entities.map(e=>[e.id,e.hp,e.cooldown,e.order?.target])
      assert.equal(checksum(result),hash)
    }
  })
}

test('directed alliances, first-hit order and queued replies survive WASM growth',()=>{
  const game={players:[{},{},{}],diplomacy:1,stances:[2,0,0]}
  const a={owner:0,hp:15},b={owner:1,hp:12},c={owner:2,hp:5}
  const hits=[
    {target:a,source:b,points:3},
    {target:b,source:a,points:4},
    {target:a,source:c,points:2}
  ]
  const replies=[]
  const fallen=resolveVolley(game,hits,hostile,(_,target,source)=>{
    assert.deepEqual([a.hp,b.hp,c.hp],[10,8,5])
    replies.push([target.owner,source.owner])
    if(replies.length===1)kernel.memory.grow(1)
  })
  assert.equal(fallen,0)
  assert.deepEqual(replies,[[0,2],[1,0]])
  assert.equal(resolveVolley(game,[],hostile,assert.fail),0)
})
