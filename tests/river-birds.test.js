import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Scene,PerspectiveCamera,Vector3} from 'three'
import {wildlife} from '../web/wildlife.js'

test('both mallards straddle the waterline and leave a hull-width wake through a full circuit',()=>{
  const scene=new Scene(),swim=wildlife(scene)
  const wake=scene.getObjectByName('mallard-wake').geometry.attributes.position
  const p=new Vector3()
  for(let i=0;i<720;i++){
    swim(i*.1)
    for(const [index,name] of ['mallard-drake','mallard-hen'].entries()){
      const duck=scene.getObjectByName(name)
      const box=new Box3().setFromObject(duck,true)
      assert.ok(box.min.y<-.32&&box.max.y>-.32)
      assert.ok(box.max.y<-.245)
      const span=Math.hypot(box.max.x-box.min.x,box.max.z-box.min.z)
      assert.ok(span>.10&&span<.20)
      for(const side of [0,1]){
        p.fromBufferAttribute(wake,(2*index+side)*wake.count/4+1)
        assert.ok(p.y>-.32&&p.y<-.315)
        const offset=p.distanceTo(duck.position)
        assert.ok(offset>.023&&offset<.031)
      }
    }
  }
})

test('camera fade preserves body and wing materials, shadows and the replay pose',()=>{
  const scene=new Scene(),fly=wildlife(scene)
  const kite=scene.getObjectByName('red-kite')
  const parts=[kite,...kite.children],materials=parts.map(p=>p.material)
  const camera=new PerspectiveCamera(42,16/9,.1,360)
  const pose=parts.map(p=>p.quaternion.clone())
  for(const angle of [0,1.3,Math.PI]){
    for(const [height,expected] of [[15,1],[7.5,.5],[3,0],[7.5,.5],[15,1]]){
      const distance=height*camera.projectionMatrix.elements[5]/2
      camera.position.copy(kite.position).add(new Vector3(Math.sin(angle)*distance,0,Math.cos(angle)*distance))
      fly(0,camera)
      assert.equal(kite.visible,expected>0)
      for(const [i,p] of parts.entries()){
        assert.equal(p.material,materials[i])
        assert.ok(Math.abs(p.material.opacity-expected)<1e-6)
        assert.equal(p.material.transparent,expected<1)
        assert.equal(p.material.depthWrite,expected===1)
        assert.equal(p.castShadow,expected===1)
        assert.ok(p.quaternion.equals(pose[i]))
      }
    }
  }
  camera.position.copy(kite.position)
  fly(0,camera)
  assert.equal(kite.visible,false)
  fly(0)
  assert.ok(kite.visible&&kite.material.opacity===1)
})
