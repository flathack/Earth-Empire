import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {archeryModel} from '../web/continental-archery.js'

for(const epoch of [3,6,9,12])test('archery store access, targets and lanes in epoch '+epoch,()=>{
  const root=archeryModel(0x4398cc,epoch)
  root.updateMatrixWorld(true)
  const door=new Box3().setFromObject(root.getObjectByName('archery-door'),true)
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)
  close(door.max.x,.9)
  close(door.min.x,-.9)
  close(door.min.y,.14)
  close(door.max.y,2.34)
  const ray=new Raycaster()
  for(const x of [-.86,-.45,0,.45,.86]){
    ray.set(new Vector3(x,2.33,.12),new Vector3(0,-1,0))
    close(ray.intersectObject(root)[0].point.y,.14)
    for(const y of [.15,.98,1.76,2.33]){
      ray.set(new Vector3(x,y,3.54),new Vector3(0,0,-1))
      assert.ok(ray.intersectObject(root)[0].point.z<-.30)
    }
  }
  for(const x of [-2.67,2.67]){
    ray.set(new Vector3(x,1.31,3.35),new Vector3(0,0,-1))
    close(ray.intersectObject(root)[0].point.z,.845)
  }
  for(const mesh of root.children){
    const {position,uv,normal}=mesh.geometry.attributes
    assert.ok(mesh.material.normalMap&&mesh.material.map&&mesh.castShadow&&mesh.receiveShadow)
    assert.ok(normal.array.every(Number.isFinite)&&uv.array.every(Number.isFinite))
    for(let i=0;i<position.count;i++){
      assert.ok(Math.abs(position.getX(i))<=4.32&&Math.abs(position.getZ(i))<=3.54)
      assert.ok(position.getY(i)>=-.021)
    }
  }
})
