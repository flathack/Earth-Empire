import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,RingGeometry} from 'three'
import {groundRing} from '../web/ground-ring.js'

test('granary and healing rings follow slopes independently without resampling static ground',()=>{
  const shape=new RingGeometry(.985,1,96).rotateX(-Math.PI/2)
  const flat=shape.attributes.position.array.slice()
  const mesh=new Mesh(shape)
  let calls=0
  const height=(x,z)=>{calls++;return .005*x*x+.14*z}
  for(const [x,z,r] of [[4,-2,10.35],[4,-2,8],[6,1,8]]){
    const ring=groundRing(mesh,shape,x,z,r,height)
    const p=ring.attributes.position
    for(let i=0;i<p.count;i++){
      const expected=height(x+r*p.getX(i),z+r*p.getZ(i))
      assert.ok(Math.abs(height(x,z)+r*p.getY(i)-expected)<1e-6)
    }
    const before=calls
    assert.equal(groundRing(mesh,shape,x,z,r,height),ring)
    assert.equal(calls,before)
    assert.notEqual(groundRing(new Mesh(shape),shape,x,z,r,height),ring)
  }
  assert.deepEqual(shape.attributes.position.array,flat)
})

test('traveller ring resamples when the terrain window changes under the same local point',()=>{
  const shape=new RingGeometry(.48,.54,48).rotateX(-Math.PI/2)
  const mesh=new Mesh(shape)
  let slope=.45
  const height=(x,z)=>slope*x-.3*z
  for(const window of [0,1,2,0]){
    const p=groundRing(mesh,shape,0,0,1,height,window).attributes.position
    for(let i=0;i<p.count;i++){
      assert.ok(Math.abs(p.getY(i)-height(p.getX(i),p.getZ(i)))<1e-6)
    }
    slope*=-1
  }
})
