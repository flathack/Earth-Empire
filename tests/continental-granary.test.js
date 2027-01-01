import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,Raycaster,Vector3} from 'three'
import {continentalGranary} from '../web/continental-granary.js'

const blue=0x4398cc,red=0xc54d32
function near(value,target){assert.ok(Math.abs(value-target)<1e-5,value+' vs '+target)}
for(const epoch of [3,6,9,12])test('continental granary has a clear loading bay and four bins in epoch '+epoch,()=>{
  const barn=continentalGranary(blue,epoch)
  barn.updateMatrixWorld(true)
  const door=new Box3().setFromObject(barn.getObjectByName('granary-door'),true)
  near(door.min.x,-.9)
  near(door.max.x,.9)
  near(door.min.y,.14)
  near(door.max.y,2.34)
  near(door.max.z,2.55)
  const ray=new Raycaster()
  function height(x,z){
    ray.set(new Vector3(x,2.335,z),new Vector3(0,-1,0))
    return ray.intersectObject(barn)[0].point.y
  }
  for(const x of [-.89,-.53,0,.53,.89]){
    for(const z of [2.67,2.86,2.99])near(height(x,z),.14)
    for(const z of [-2,0,2])near(height(x,z),.14)
  }
  for(const sign of [-1,1]){
    ray.set(new Vector3(0,2.11,0),new Vector3(sign,0,0))
    near(ray.intersectObject(barn)[0].distance,3.75)
    ray.set(new Vector3(2,2.11,0),new Vector3(0,0,sign))
    near(ray.intersectObject(barn)[0].distance,2.25)
    for(const z of [-1.04,1.04]){
      near(height(sign*1.185,z),.14)
      near(height(sign*1.21,z),1.626)
      near(height(sign*3.59,z),1.62)
      near(height(sign*3.61,z),.14)
      assert.ok(height(sign*2.4,z)>1.62)
      for(const d of [-1,1]){
        near(height(sign*2.4,z+d*.92),1.62)
        near(height(sign*2.4,z+d*.93),.14)
      }
    }
  }
  ray.set(new Vector3(0,.15,0),new Vector3(0,1,0))
  near(ray.intersectObject(barn)[0].point.y,2.759)
  assert.ok(barn.children.length<=5)
  let triangles=0
  for(const mesh of barn.children){
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    assert.ok(mesh.material.isMeshStandardMaterial&&mesh.material.map&&mesh.material.normalMap)
    const {position,normal,uv}=mesh.geometry.attributes
    triangles+=position.count/3
    assert.ok(normal.array.every(Number.isFinite)&&uv.array.every(Number.isFinite))
    for(let i=0;i<position.count;i++){
      assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=6)
      assert.ok(position.getY(i)>=-.021&&position.getY(i)<=6.4)
    }
  }
  assert.ok(triangles<8000)
})

test('granary styles share only immutable meshes and separate hatch colours',()=>{
  const styles=new Set()
  for(const [a,b] of [[1,5],[6,8],[9,11],[12,15]]){
    const first=continentalGranary(blue,a),second=continentalGranary(red,b)
    const hatch=first.getObjectByName('granary-team'),other=second.getObjectByName('granary-team')
    styles.add(hatch.geometry)
    assert.equal(hatch.geometry,other.geometry)
    assert.equal(hatch.material.color.getHex(),blue)
    assert.equal(other.material.color.getHex(),red)
    hatch.position.y=-1
    assert.equal(continentalGranary(blue,b).getObjectByName('granary-team').position.y,0)
  }
  assert.equal(styles.size,4)
})
