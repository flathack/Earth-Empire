import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {continentalUniversity} from '../web/continental-university.js'

const blue=0x4398cc,red=0xc54d32
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-5,actual+' vs '+expected)
for(const epoch of [3,6,9,12])test('continental university reading hall and entrance in epoch '+epoch,()=>{
  const model=continentalUniversity(blue,epoch)
  model.updateMatrixWorld(true)
  const door=model.getObjectByName('university-door')
  const bounds=new Box3().setFromObject(door,true)
  close(bounds.min.x,-.9)
  close(bounds.max.x,.9)
  close(bounds.min.y,.14)
  close(bounds.max.y,2.34)
  close(bounds.max.z,2.55)
  const ray=new Raycaster()
  // The door is closed. Check the full-width approach in front of the handles.
  for(const z of [2.64,2.8,2.99])for(const x of [-.899,-.6,0,.6,.899]){
    ray.set(new Vector3(x,2.339,z),new Vector3(0,-1,0))
    close(ray.intersectObject(model)[0].point.y,.14)
  }
  for(const s of [-1,1]){
    ray.set(new Vector3(0,1.4,0),new Vector3(s,0,0))
    close(ray.intersectObject(model)[0].distance,3.75)
    for(const x of [-2,2]){
      ray.set(new Vector3(x,1.4,0),new Vector3(0,0,s))
      close(ray.intersectObject(model)[0].distance,2.25)
    }
  }
  const phases=new Set()
  for(const mesh of model.children){
    phases.add(mesh.userData.phase)
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    assert.ok(mesh.material.isMeshStandardMaterial&&mesh.material.map&&mesh.material.normalMap)
    const {position,uv,normal}=mesh.geometry.attributes
    assert.ok(uv.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i++){
      assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=6)
      assert.ok(position.getY(i)>=-.021&&position.getY(i)<=8)
    }
  }
  assert.deepEqual(phases,new Set([0,1,2]))
})

test('continental universities share geometry by era but preserve team dyes and construction state',()=>{
  const templates=new Set()
  for(const [a,b] of [[1,5],[6,8],[9,11],[12,15]]){
    const first=continentalUniversity(blue,a),second=continentalUniversity(red,b)
    const door=first.getObjectByName('university-door')
    assert.equal(door.geometry,second.getObjectByName('university-door').geometry)
    templates.add(door.geometry)
    for(const [model,team] of [[first,blue],[second,red]]){
      const stripes=model.children.filter(m=>m.name==='university-team')
      assert.equal(stripes.length,2)
      for(const stripe of stripes)assert.equal(stripe.material.color.getHex(),team)
    }
    door.scale.y=.25
    assert.equal(second.getObjectByName('university-door').scale.y,1)
  }
  assert.equal(templates.size,4)
})
