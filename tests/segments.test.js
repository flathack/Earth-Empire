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

test('A* returns a reversed path, exempts a destination dock only on approach and keeps local detours strict',()=>{
  const a={x:-6,z:0},dock={type:'dock',x:6,z:0}
  const bank={x:5,z:0,dock}
  const nodes=[{x:-3,z:3},{x:-3,z:-3},{x:3,z:3},{x:3,z:-3}]
  const port=segmentSet([{type:'house',x:0,z:0},dock])
  assert.deepEqual(port.route(nodes,a,bank,false),[nodes[2],nodes[0]])
  assert.equal(port.route(nodes,a,bank,false,true),null)
  assert.equal(port.route(nodes,a,{...dock},false),null)
  assert.deepEqual(port.route(nodes,a,dock,false),[nodes[2],nodes[0]])
  assert.deepEqual(segmentSet([]).route([],a,bank,false),[])
})

test('near ties preserve the distinct route and local detour roundings of b98f19d',()=>{
  const graph=segmentSet([{type:'house',x:0,z:0}])
  const nodes=[{x:1,z:3.000000000000001},{x:-1,z:-3}]
  const a={x:-6,z:0},b={x:6,z:0}
  assert.deepEqual(graph.route(nodes,a,b,false),[nodes[1]])
  assert.deepEqual(graph.route(nodes,a,b,false,true),[nodes[0]])
})
