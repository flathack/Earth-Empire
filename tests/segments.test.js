import test from 'node:test'
import assert from 'node:assert/strict'
import {segmentSet} from '../src/segments.js'

test('only the actual target or its dock is exempt, even across room switches',()=>{
  const a={x:1.75,z:10},dock={type:'dock',x:1.75,z:3}
  const bank={x:1.75,z:4,dock}
  const port=segmentSet([dock]),empty=segmentSet([]),other=segmentSet([{...dock}])
  assert.equal(port.clear(a,dock,true),true)
  assert.equal(port.clear(a,bank,true),true)
  assert.equal(other.clear(a,bank,true),false)
  assert.equal(empty.clear(a,bank,true),true)
  assert.equal(port.clear(a,{...dock},true),false)
  assert.equal(port.clear(a,bank,true),true)
})

test('in-place changes to location and gate footprint invalidate cached edges',()=>{
  const site={type:'wall',x:2.375,z:1.25}
  const wall=segmentSet([site]),a={x:0,z:0},b={x:4,z:0}
  assert.equal(wall.matches([site]),true)
  assert.equal(wall.clear(a,b,false),true)
  site.type='gate'
  assert.equal(wall.matches([site]),false)
  const gate=segmentSet([site])
  assert.equal(gate.clear(a,b,false),false)
  site.x+=0.001
  assert.equal(gate.matches([site]),false)
})
