import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {kernel} from '../web/kernel.js'

test('spherical placement, roads, formations, vision, combat and AI match native Rust in WASM',()=>{
  const rows=execFileSync('cargo',['run','--locked','--quiet','-p','earth-sim','--example','globe_field'],
    {encoding:'utf8'}).trim().split('\n').map(line=>JSON.parse(line))
  assert.equal(rows.length,6)
  for(const [[radius,seed],expected] of rows){
    const ptr=kernel.globe_field_audit(radius,seed)
    assert.ok(ptr,'globe_field_audit returned null for '+radius+'/'+seed)
    const actual=[...new Uint32Array(kernel.memory.buffer,ptr,8)]
    assert.deepEqual(actual,expected,'mismatch for radius '+radius+' seed '+seed)
    assert.ok(actual[0]>=2)
    assert.ok(actual[1]>=2)
    assert.equal(actual[2],9)
    assert.equal(actual[3],201)
    assert.equal(actual[4],4)
    assert.equal(actual[5],15)
  }
})
