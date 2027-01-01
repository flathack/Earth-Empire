import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {continentalTemple} from '../web/continental-temple.js'

const blue=0x4398cc,red=0xc54d32
function close(a,b){
  assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)
}

for(const epoch of [3,6,9,12])test('continental temple fits its plinth and preserves a clear aisle in epoch '+epoch,()=>{
  const root=continentalTemple(blue,epoch)
  root.updateMatrixWorld(true)
  const door=new Box3().setFromObject(root.getObjectByName('temple-door'),true)
  close(door.min.x,-.9)
  close(door.max.x,.9)
  close(door.min.y,.14)
  close(door.max.y,2.34)
  close(door.max.z,2.55)
  const ray=new Raycaster()
  function first(origin,direction){
    ray.set(new Vector3(...origin),new Vector3(...direction))
    return ray.intersectObject(root)[0]
  }
  // 25 cm walls enclose a 7.5 × 4.5 m hall.
  for(const s of [-1,1]){
    close(first([0,1.5,0],[s,0,0]).distance,3.75)
    close(first([1.93,1.5,0],[0,0,s]).distance,2.25)
  }
  // The door is closed. Test the aisle and porch separately from its hardware.
  for(const x of [-.89,-.5,0,.5,.89]){
    for(const z of [-2,-1,0,1,2.2,2.68,2.8,2.99])
      close(first([x,2.339,z],[0,-1,0]).point.y,.14)
    close(first([x,2,3.01],[0,-1,0])?.point.y??0,0)
    for(const y of [.15,.98,1.91,2.339])
      assert.ok(first([x,y,4],[0,0,-1]).point.z<2.66)
  }
  let triangles=0
  for(const mesh of root.children){
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    assert.ok(mesh.material.isMeshStandardMaterial&&mesh.material.map&&mesh.material.normalMap)
    const {position,normal,uv}=mesh.geometry.attributes
    triangles+=position.count/3
    assert.ok(normal.array.every(Number.isFinite)&&uv.array.every(Number.isFinite))
    for(let i=0;i<position.count;i++){
      assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=6)
      assert.ok(position.getY(i)>=-1e-6&&position.getY(i)<=9)
    }
  }
  assert.ok(triangles<11000)
})

test('temple shares geometry per architectural style while keeping team materials and poses separate',()=>{
  const roofs=new Set()
  for(const [a,b] of [[1,5],[6,8],[9,11],[12,15]]){
    const first=continentalTemple(blue,a),other=continentalTemple(red,b)
    const shell=m=>m.getObjectByName('temple-clay').geometry
    const dye=m=>m.getObjectByName('temple-team').material.color.getHex()
    roofs.add(shell(first))
    assert.equal(shell(first),shell(other))
    assert.equal(dye(first),blue)
    assert.equal(dye(other),red)
    first.scale.y=.25
    assert.equal(continentalTemple(blue,a).scale.y,1)
  }
  assert.equal(roofs.size,4)
})
