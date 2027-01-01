import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {kernel} from '../web/kernel.js'

test('multi-body spherical simulation matches native Rust across all four seeds',()=>{
  const rows=execFileSync('cargo',['run','--locked','--quiet','-p','earth-sim','--example','multi_body'],
    {encoding:'utf8'}).trim().split('\n').map(line=>JSON.parse(line))
  assert.equal(rows.length,4)
  for(const [seed,transits,expected,ageHash] of rows){
    assert.deepEqual([
      kernel.multi_body_transit_ticks(0,1),
      kernel.multi_body_transit_ticks(1,2),
      kernel.multi_body_transit_ticks(0,2),
    ],transits)
    const ptr=kernel.multi_body_audit(seed)
    assert.ok(ptr,'WASM multi_body_audit returned null for seed '+seed)
    // Reacquire memory view after WASM call in case linear memory grew.
    const actual=[...new Uint32Array(kernel.memory.buffer,ptr,12)]
    assert.deepEqual(actual,expected,'seed '+seed+' mismatch')
    assert.notEqual(ageHash,'0')
    assert.equal(BigInt.asUintN(64,kernel.globe_age_audit(seed)).toString(),ageHash)
    assert.equal(actual[8],3)
    assert.equal(actual[9],1)
    assert.equal(actual[10],100)
    assert.equal(actual[11],31)
  }
})
