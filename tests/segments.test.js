import test from 'node:test'
import {createHash} from 'node:crypto'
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
  const port=segmentSet([{type:'house',x:0,z:0},dock])
  const path=[
    {x:1.0404525613121336,z:-1.8021166990577873},
    {x:-3.822560696626708e-16,z:-2.0809051226242667},
    {x:-1.0404525613121343,z:-1.802116699057787}
  ]
  assert.deepEqual(port.route(a,bank,false),path)
  assert.equal(port.route(a,bank,false,true),null)
  assert.equal(port.route(a,{...dock},false),null)
  assert.deepEqual(port.route(a,dock,false),path)
  assert.deepEqual(segmentSet([]).route(a,bank,false),[])
})

test('near ties preserve the two routes around a house from a88f4ca',()=>{
  const graph=segmentSet([{type:'house',x:0,z:0}])
  const a={x:-6,z:0},b={x:6,z:0}
  const normal=graph.route(a,b,false)
  assert.equal(normal[1].z,-2.0809051226242667)
  assert.equal(graph.route(a,b,false,true)[1].z,2.0809051226242667)
  assert.deepEqual(graph.route(a,b,false),normal)
})

test('the same obstacles across rooms switch between bridge and open ground',()=>{
  const a={x:20,z:10},b={x:20,z:-10},empty=segmentSet([])
  for(const river of [true,false,true]){
    const path=river?[{x:4.9,z:-4},{x:4.9,z:4}]:[]
    assert.deepEqual(empty.route(a,b,river),path)
    assert.deepEqual(empty.route(a,b,river,true),path)
  }
})

// Baseline from graph(), route() and detour() in a88f4ca, before the host
// stopped calculating the ring around every obstacle. Keep input order fixed.
test('6000 fixed-map routes match the old waypoint coordinates and order',()=>{
  let state=380
  const coordinate=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32)*100-50
  const point=()=>({x:coordinate(),z:coordinate()})
  const types=['wall','gate','house','dock','town']
  const paths=[]
  for(let n=0;n<300;n++){
    const buildings=Array.from({length:1+n%20},(_,i)=>({...point(),type:types[i%types.length]}))
    const graph=segmentSet(buildings)
    for(let j=0;j<20;j++){
      const start=point(),site=buildings[j%buildings.length]
      const end=[point(),site,{...site},{...point(),dock:site},start][j%5]
      paths.push(graph.route(start,end,n%2===0,j%3===0))
    }
  }
  assert.equal(paths.filter(path=>path===null).length,1615)
  assert.equal(paths.filter(path=>path?.length).length,1214)
  assert.equal(createHash('sha256').update(JSON.stringify(paths)).digest('hex'),
    '63d73217ab491f77d5f06a2eea40d7c6962d8644dab35a9b0771a1ec57ee39fd')
})
