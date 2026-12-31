import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {advanceWonders} from '../src/wonders.js'

const hold=(members,elapsed)=>({members,elapsed})
const wonder=(owner,extra={})=>({type:'pharos',owner,hp:1,...extra})
const match=(n,entities,wonderClocks=[])=>({
  settings:{wonderTarget:1,wonderSeconds:60},players:Array.from({length:n},()=>({})),
  winner:null,entities,wonderClocks
})

test('interleaved rooms keep separate clocks and all eight final holds survive a tie',()=>{
  const large=match(8,Array.from({length:8},(_,i)=>wonder(i)))
  const small=match(2,[wonder(0,{planned:true}),wonder(0,{hp:0}),wonder(0,{buildLeft:1}),wonder(1)])
  advanceWonders(large,255)
  advanceWonders(small,3)
  assert.deepEqual(small.wonderClocks,[hold(2,1)])
  large.wonderClocks.reverse()
  for(const clock of large.wonderClocks)clock.elapsed=599
  advanceWonders(large,255)
  assert.deepEqual(large.wonderClocks,Array.from({length:8},(_,i)=>hold(1<<i,600)))
  assert.deepEqual([large.winner,large.victors,large.wonderVictory],[0,1,true])
  advanceWonders(small,3)
  assert.deepEqual(small.wonderClocks,[hold(2,2)])
  assert.equal(small.winner,null)
  assert.equal(small.victors,undefined)
})

test('an alliance spanning both stance words resets even one step before victory',()=>{
  const game=match(8,[wonder(7),wonder(2)], [hold(128,599)])
  game.stances=[0,0,128,0,0,0,0,4]
  advanceWonders(game,255)
  assert.deepEqual(game.wonderClocks,[hold(132,0)])
  assert.equal(game.winner,null)
  game.wonderClocks[0].elapsed=599
  advanceWonders(game,255)
  assert.deepEqual(game.wonderClocks,[hold(132,600)])
  assert.deepEqual([game.winner,game.victors],[2,132])
})

// Baseline from 6ac9cae, before the clock update moved to Rust.
// All twelve directed relationships, every survivor mask and three goals.
test('four-seat clocks reproduce the pre-port results for 196608 decisions',()=>{
  const hash=createHash('sha256')
  const game=match(4,Array.from({length:10},(_,i)=>wonder(i%4)))
  let wins=0
  for(let code=0;code<4096;code++){
    game.stances=[0,0,0,0]
    let bit=0
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      if(i===j)continue
      if(code&(1<<bit))game.stances[i]|=1<<j
      bit++
    }
    for(let alive=0;alive<16;alive++)for(const required of [1,2,6]){
      const next={...game,settings:{...game.settings,wonderTarget:required},
        wonderClocks:[1,2,4,8].map(mask=>hold(mask,599))}
      advanceWonders(next,alive)
      if(next.wonderVictory)wins++
      hash.update(JSON.stringify([next.winner,next.victors,next.wonderVictory,next.wonderClocks]))
    }
  }
  assert.equal(wins,109592)
  assert.equal(hash.digest('hex'),'b59d192f1ad8ecb4d5d7ac5fe524eda9ba163f56e19fee252a234ce3dc1f51e9')
})
