import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Scene,Vector3} from 'three'
import {fireEffects} from '../web/fire.js'

test('a siege stone follows the launch bearing over uneven terrain until impact',()=>{
  const scene=new Scene(),show=fireEffects(scene,x=>x/2)
  const source=new Object3D(),victim=new Object3D(),nodes=new Map([[1,source],[2,victim]])
  source.userData.shot=Object.freeze({sx:2,sz:5,x:8,z:13,tick:2,flight:6,target:2})
  source.userData.releasePoint=new Vector3(0,2,1)
  show(nodes,0,2)
  const trace=scene.children[0]
  assert.equal(trace.geometry.type,'IcosahedronGeometry')
  assert.deepEqual(trace.position.toArray(),[2.6,3,5.8])
  source.position.set(13,0,7)
  source.rotation.y=2
  victim.position.set(26,0,10)
  show(nodes,0,5)
  const middle=new Vector3(5.3,3.55+Math.hypot(9,1.1)/4,9.4)
  assert.ok(trace.position.distanceTo(middle)<1e-8)
  nodes.delete(2)
  show(nodes,0,6)
  assert.equal(trace.visible,false)
  nodes.set(2,victim)
  show(nodes,0,7)
  assert.equal(trace.visible,true)
  show(nodes,0,8)
  assert.equal(trace.visible,false)

  // A reused effect must lose its stone geometry, material and scale.
  const rock=trace.material
  delete source.userData.releasePoint
  show(nodes,0,3)
  assert.equal(trace.geometry.type,'CylinderGeometry')
  assert.notEqual(trace.material,rock)
  source.userData.releasePoint=new Vector3(0,1.8,-1)
  show(nodes,0,2)
  assert.equal(trace.material,rock)
  assert.equal(trace.scale.y,1)
  assert.equal(trace.position.x,1.4)
  assert.equal(scene.children.length,1)
})
