import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bodies,FALL_MS,HOLD_MS} from '../web/bodies.js'
import {ramModel} from '../web/ram-model.js'
import {nearWater} from '../web/model-key.js'

function figure(id,x=0,z=0){
  const node=new T.Group()
  node.userData.id=id
  node.position.set(x,0,z)
  node.rotation.y=.4
  const mark=new T.Group()
  node.add(mark)
  return node
}

test('fallen figures keep their node, rotate to the ground and expire',()=>{
  const scene=new T.Scene(),node=figure(3,5,6)
  scene.add(node)
  const layer=bodies(scene,4)
  const entry=layer.add(node)
  assert.equal(layer.count(),1)
  assert.equal(scene.children.length,1)
  assert.equal(scene.children[0],entry.wrapper)
  assert.deepEqual(entry.wrapper.position.toArray(),[5,0,6])
  assert.equal(entry.wrapper.rotation.y,.4)
  assert.equal(node.position.x,0)
  assert.equal(node.rotation.y,0)
  layer.update(1000)
  assert.equal(entry.fall.rotation.z,0)
  layer.update(1000+FALL_MS/2)
  assert.ok(Math.abs(Math.abs(entry.fall.rotation.z)-Math.PI/4)<1e-6)
  assert.equal(entry.side,1)
  layer.update(1000+FALL_MS-1)
  assert.ok(Math.abs(entry.fall.rotation.z-Math.PI/2)<.01)
  layer.update(1000+FALL_MS+HOLD_MS-1)
  assert.equal(layer.count(),1)
  layer.update(1000+FALL_MS+HOLD_MS)
  assert.equal(layer.count(),0)
  assert.equal(scene.children.length,0)
})

test('body manager caps entries, uses different sides and clears on reset',()=>{
  const scene=new T.Scene(),layer=bodies(scene,2)
  for(let id=1;id<=4;id++){
    const node=figure(id,id,0)
    scene.add(node)
    layer.add(node)
  }
  assert.equal(layer.count(),2)
  assert.equal(scene.children.length,2)
  layer.reset()
  assert.equal(layer.count(),0)
  assert.equal(scene.children.length,0)
  const odd=figure(1),even=figure(2)
  scene.add(odd,even)
  const first=layer.add(odd),second=layer.add(even)
  assert.equal(first.side,1)
  assert.equal(second.side,-1)
})

test('death effects are suppressed near navigable water but not on dry land',()=>{
  assert.equal(nearWater({mapType:'river'},0,0),true)
  assert.equal(nearWater({mapType:'river'},0,4),true)
  assert.equal(nearWater({mapType:'river'},-10,16),false)
  assert.equal(nearWater({mapType:'plains'},0,0),false)
  const generated={mapType:'generated',terrainKind:1,mapSize:2,mapPlayers:2,seed:42}
  assert.equal(nearWater(generated,-61.36,30.16),false)
  assert.equal(nearWater({mapType:'river'},NaN,0),true)
  assert.equal(nearWater(null,0,0),true)
})

for(const unit of ['ram','heavy-ram'])test(unit+' leaves only wreckage and expires on the playback clock',()=>{
  const scene=new T.Scene(),layer=bodies(scene),node=ramModel(unit,0x145bbc)
  Object.assign(node.userData,{id:7,unit})
  node.position.set(5,1,6)
  node.rotation.y=.4
  scene.add(node)
  const {wrapper,fall}=layer.add(node)
  assert.deepEqual(wrapper.position.toArray(),[5,1,6])
  assert.equal(wrapper.rotation.y,.4)
  assert.ok(fall.getObjectByName('ram-wreck'))
  assert.equal(scene.getObjectByName('ram-operator-left'),undefined)
  layer.update(120)
  layer.update(120+HOLD_MS+FALL_MS-1)
  assert.ok(fall.position.y<-1)
  layer.update(120+HOLD_MS+FALL_MS)
  assert.equal(scene.children.length,0)
})
