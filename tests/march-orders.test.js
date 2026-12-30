import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {command,createGame} from '../src/sim.js'
import {formations} from '../web/formations.js'

function members(count,shape){
  return Array.from({length:count},(_,i)=>({
    id:i+1,type:'villager',owner:0,x:1+i%12,z:12+Math.floor(i/12),hp:65,facing:0.25,
    formation:shape==='mixed'?formations[i%8]:shape,
    order:{type:'move',x:3,z:-16,guard:i%4===0,waypoints:i%3===0?[]:[{type:'move',x:4,z:-15.25}]}
  }))
}

test('invalid input or a full last queue leaves all 200 orders and facings untouched',()=>{
  const game=createGame(2)
  game.entities=members(200,'circle')
  game.entities.at(-1).order.waypoints=Array.from({length:32},()=>({type:'move',x:0,z:13}))
  const ids=game.entities.map(e=>e.id).reverse()
  const cmd={type:'patrol',ids,x:2,z:23,append:true}
  const before=structuredClone(game.entities)
  for(const [extra,error] of [[{x:'1'},'position'],[{x:6,z:0,heading:4},'position'],
    [{heading:null},'invalid'],[{heading:Infinity},'invalid'],[{heading:Math.PI+1e-8},'invalid'],[{},'queue']]){
    assert.equal(command(game,0,{...cmd,...extra}),error)
    assert.deepEqual(game.entities,before)
  }
  assert.equal(command(game,0,{...cmd,append:false}),null)
  assert.ok(game.entities.every(e=>e.order.patrol&&!e.order.waypoints&&e.facing===undefined))
})

// Complete serialized order sequences from e5ad36f, before the Rust port.
for(const profile of ['EE','AoC'])test(profile+' patrol, append, guard and formation orders match e5ad36f',()=>{
  const hash=createHash('sha256')
  for(const settings of [{mapType:'river'},{mapType:'plains',seed:42},{mapType:'generated',terrainKind:3,mapSize:0,seed:42}]){
    const game=createGame(2,{profile,...settings})
    for(const movement of [undefined,1,2,3,4,5,6,7,8]){
      game.movement=movement
      for(const count of [1,2,7,200])for(const shape of [undefined,...formations,'mixed']){
        game.entities=members(count,shape)
        const ids=game.entities.map(e=>e.id).reverse()
        for(const [type,append,x,z,heading] of [['move',true,1.125,18.75],['patrol',true,0,-13,Math.PI],
          ['move',false,-3.25,0,-.8],['move',true,43.25,-42.5]]){
          const error=command(game,0,{type,ids,x,z,append,heading})
          hash.update(JSON.stringify([error,game.entities.map(e=>[e.facing,e.order])]))
        }
      }
    }
  }
  assert.equal(hash.digest('hex'),'5d58023cacefa61aca1aa73d29cf44eba6cb3393cf54f7214c9c8fbba83a5cb4')
})
