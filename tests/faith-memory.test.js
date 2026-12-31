import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,hostile} from '../src/sim.js'
import {faithStep} from '../src/faith.js'
import {kernel} from '../web/kernel.js'

// A fresh WASM instance is important. Earlier matches could leave a large
// reusable status buffer and hide a stale view on the first allocation.
test('large status wave survives WASM growth and reuses the enlarged buffer',()=>{
  const game=createGame(2)
  const citizen=game.entities.find(e=>e.type==='villager')
  const before=kernel.memory.buffer.byteLength
  // Eight f64 entries per citizen. Even a larger initial heap must grow.
  const count=Math.max(4000,Math.floor(before/64)+1)
  game.entities=Array.from({length:count},(_,i)=>({...citizen,id:i+1}))
  const last=game.entities.at(-1)
  last.affliction={kind:'malaria',left:20}
  for(const left of [19,18]){
    game.tick++
    faithStep(game,new Map(),hostile)
    assert.ok(kernel.memory.buffer.byteLength>before)
    assert.deepEqual(last.affliction,{kind:'malaria',left})
    assert.equal(game.entities[0].affliction,undefined)
    assert.equal(last.hp,citizen.hp)
  }
})
