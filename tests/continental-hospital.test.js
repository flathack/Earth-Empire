import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,Raycaster,Vector3} from 'three'
import {continentalHospital} from '../web/continental-hospital.js'

const blue=0x4398cc,red=0xc54d32
function near(value,target){assert.ok(Math.abs(value-target)<1e-5,value+' vs '+target)}
for(const epoch of [3,6,9,12])test('continental hospital has a clear stretcher approach and four beds in epoch '+epoch,()=>{
  const ward=continentalHospital(blue,epoch)
  ward.updateMatrixWorld(true)
  const door=new Box3().setFromObject(ward.getObjectByName('hospital-door'),true)
  near(door.min.x,-.9)
  near(door.max.x,.9)
  near(door.min.y,.14)
  near(door.max.y,2.34)
  near(door.max.z,2.55)
  const ray=new Raycaster()
  function height(x,z){
    ray.set(new Vector3(x,2.335,z),new Vector3(0,-1,0))
    return ray.intersectObject(ward)[0].point.y
  }
  for(const x of [-.89,-.53,0,.53,.89]){
    for(const z of [2.67,2.86,2.99])near(height(x,z),.14)
    for(const z of [-2,0,2])near(height(x,z),.14)
  }
  for(const sign of [-1,1]){
    ray.set(new Vector3(0,1.12,0),new Vector3(sign,0,0))
    near(ray.intersectObject(ward)[0].distance,3.75)
    ray.set(new Vector3(2,1.12,0),new Vector3(0,0,sign))
    near(ray.intersectObject(ward)[0].distance,2.25)
    for(const z of [-1.1,1.1]){
      near(height(sign*2.75,z),.842)
      near(height(sign*1.74,z),.14)
      near(height(sign*1.76,z),.658)
    }
  }
  for(const mesh of ward.children){
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    assert.ok(mesh.material.isMeshStandardMaterial&&mesh.material.map&&mesh.material.normalMap)
    const {position,normal,uv}=mesh.geometry.attributes
    assert.ok(normal.array.every(Number.isFinite)&&uv.array.every(Number.isFinite))
    for(let i=0;i<position.count;i++){
      assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=6)
      assert.ok(position.getY(i)>=-.021&&position.getY(i)<=6.4)
    }
  }
})

test('hospital styles share only immutable meshes and separate canvas colours',()=>{
  const styles=new Set()
  for(const [a,b] of [[1,5],[6,8],[9,11],[12,15]]){
    const first=continentalHospital(blue,a),second=continentalHospital(red,b)
    const canvas=first.getObjectByName('hospital-team'),other=second.getObjectByName('hospital-team')
    styles.add(canvas.geometry)
    assert.equal(canvas.geometry,other.geometry)
    assert.equal(canvas.material.color.getHex(),blue)
    assert.equal(other.material.color.getHex(),red)
    canvas.position.y=-1
    assert.equal(continentalHospital(blue,b).getObjectByName('hospital-team').position.y,0)
  }
  assert.equal(styles.size,4)
})
