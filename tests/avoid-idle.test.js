import test from 'node:test'
import assert from 'node:assert/strict'
import {avoidIdle,segmentSet} from '../src/segments.js'
import {terrainPath} from '../web/terrain-rules.js'

const field={mapType:'generated',terrainKind:3,mapPlayers:2,mapSize:0,seed:42}
function attempt(x,{settings=field,movement=5,target=8,extra=[]}={}){
  const waypoint={x:2,z:0},path=[waypoint],unit={x:0,z:0,order:{x:target,z:0,path}}
  const idle={type:'soldier',hp:50,x,z:0}
  const game={settings,movement,entities:[unit,...extra,idle]}
  const permits=new Map([[unit,true]])
  avoidIdle({settings,river:false,buildings:[]},game,unit,e=>e.type==='soldier',permits)
  return {unit,waypoint,path,order:unit.order,permitted:permits.has(unit)}
}

test('generated detours use the same path as an explicit search with a temporary obstacle',()=>{
  const {unit,order,permitted}=attempt(2)
  assert.equal(permitted,false)
  assert.ok(order.detour.length)
  assert.deepEqual(order.detour,terrainPath(field,unit,order,false,[[2,0,.35]]))
  assert.ok(!('path' in order))
  const ordinary=attempt(1)
  assert.equal(ordinary.permitted,false)
  assert.equal(ordinary.order.path,ordinary.path)
  assert.deepEqual(ordinary.order.detour,terrainPath(field,ordinary.unit,ordinary.waypoint,false,[[1,0,.35]]))
})

test('old rules, moving units and dead units do not consume a search permit',()=>{
  const extra=[{type:'soldier',hp:0,x:1,z:0},{type:'soldier',hp:50,x:1,z:0,order:{type:'move'}},
    {type:'boat',hp:50,x:1,z:0}]
  for(const result of [attempt(2,{movement:4}),attempt(4,{extra})]){
    assert.equal(result.permitted,true)
    assert.equal(result.order.path,result.path)
    assert.ok(!('detour' in result.order))
  }
})

test('a failed bypass spends the permit without removing the main path or replacing the active graph',()=>{
  const settings={mapType:'plains'}
  const graph=segmentSet([{type:'house',x:4,z:0}])
  const clear=()=>graph.clear({x:0,z:0},{x:8,z:0},false)
  assert.equal(clear(),false)
  const {order,path,permitted}=attempt(2,{settings,target:2})
  assert.equal(permitted,false)
  assert.equal(order.path,path)
  assert.equal(order.detour,null)
  assert.equal(clear(),false)
  const stopped=attempt(1,{settings,target:1})
  assert.equal(stopped.order,null)
  assert.equal(stopped.permitted,true)
})
