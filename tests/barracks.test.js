import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {barracksModel} from '../web/barracks.js'

const blue=0x4398cc
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-5,actual+' vs '+expected)
for(const epoch of [3,6,9,12])test('continental barracks dimensions and doorway in epoch '+epoch,()=>{
  const root=barracksModel(blue,epoch)
  root.updateMatrixWorld(true)
  const door=root.getObjectByName('barracks-door')
  const box=new Box3().setFromObject(door,true)
  close(box.min.x,-.9)
  close(box.max.x,.9)
  close(box.min.y,.14)
  close(box.max.y,2.34)
  close(box.max.z,2.55)
  const ray=new Raycaster()
  // The door is shut. Check the approach before its pulls, then the
  // floor and inner wall faces from inside the room.
  for(const x of [-.84,-.43,0,.43,.84]){
    for(const z of [2.67,2.84,2.99]){
      ray.set(new Vector3(x,2.33,z),new Vector3(0,-1,0))
      close(ray.intersectObject(root)[0].point.y,.14)
    }
  }
  for(const [x,z,distance] of [[-1,0,3.75],[1,0,3.75],[0,1,2.25],[0,-1,2.25]]){
    ray.set(new Vector3(x?0:1.9,1,0),new Vector3(x,0,z))
    close(ray.intersectObject(root)[0].distance,distance)
  }
  for(const mesh of root.children){
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    assert.ok(mesh.material.isMeshStandardMaterial&&mesh.material.map&&mesh.material.normalMap)
    const {position,normal,uv}=mesh.geometry.attributes
    assert.ok(normal.array.every(Number.isFinite)&&uv.array.every(Number.isFinite))
    for(let i=0;i<position.count;i++){
      assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=6)
      assert.ok(position.getY(i)>=-.021&&position.getY(i)<=6.3)
    }
  }
})

test('barracks share geometry within one style without leaking construction or team colours',()=>{
  const make=(team,epoch)=>barracksModel(team,epoch)
  const red=0xc54d32
  const part=m=>m.getObjectByName('barracks-team')
  const styles=new Set()
  for(const [a,b] of [[1,5],[6,8],[9,11],[12,15]]){
    const first=make(blue,a),other=make(red,b)
    styles.add(part(first).geometry)
    assert.equal(part(first).geometry,part(other).geometry)
    assert.equal(part(first).material.color.getHex(),blue)
    assert.equal(part(other).material.color.getHex(),red)
    first.scale.y=.25
    assert.equal(make(blue,a).scale.y,1)
  }
  assert.equal(styles.size,4)
})
