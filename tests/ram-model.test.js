import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {ramModel} from '../web/ram-model.js'
import {mountCrowd} from '../web/mount-crowd.js'

const close=(a,b,tolerance=.00001)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b)
function parts(root,name){
  const found=[]
  root.traverse(p=>{if(p.name===name)found.push(p)})
  return found
}
function triangles(root){
  let n=0
  root.traverseVisible(p=>{
    if(!p.isMesh)return
    assert.ok(p.castShadow&&p.receiveShadow)
    n+=p.geometry.index.count/3
  })
  return n
}
for(const unit of ['ram','heavy-ram']){
  const heavy=unit==='heavy-ram'
  test(unit+' suspension holds the beam level at impact and recoil at every LOD',()=>{
    const root=ramModel(unit,0x145bbc)
    const {poseRam}=root.userData,beam=root.getObjectByName('beam')
    const slings=parts(root,'sling')
    assert.equal(slings.length,2)
    const costs=[]
    for(const distance of [5,36,90]){
      poseRam(distance,false,0)
      costs.push(triangles(root))
      const box=new T.Box3().setFromObject(root)
      close(box.min.y,0)
      close(box.max.z,heavy?1.1:.7,.005)
      assert.equal(box.max.y>2,heavy)
      const impact=beam.position.clone()
      for(const ticks of [1.25,3,7,0]){
        poseRam(distance,false,ticks)
        for(const arm of slings){
          const pin=new T.Vector3(0,-.72,0).applyQuaternion(arm.quaternion)
          close(arm.position.y+pin.y,beam.position.y)
          close(pin.z,beam.position.z)
        }
        if(ticks===3)assert.ok(beam.position.z<0)
        if(ticks===7)close(beam.position.z,0)
        if(!ticks)close(beam.position.distanceTo(impact),0)
      }
    }
    const crew=parts(root,'ram-operator-left').concat(parts(root,'ram-operator-right'))
    assert.equal(crew.length,2)
    poseRam(5,false,0)
    const operators=crew.reduce((sum,n)=>sum+triangles(n),0)
    assert.ok(operators<5500&&costs[0]-operators<12000)
    assert.ok(costs[0]<17000&&costs[0]>costs[1]&&costs[1]>costs[2]&&costs[2]<5000)
    poseRam(5,false,0)
    assert.equal(triangles(root),costs[0])
  })
  test(unit+' wheel motion follows actual travel and wheel contact follows a sloping terrain',()=>{
    const n=ramModel(unit,0x123456)
    const wheels=parts(n,'wheel')
    assert.equal(wheels.length,4)
    n.position.z=.335
    n.userData.poseRam(4,false,6)
    for(const w of wheels)close(w.rotation.x,1)
    n.rotation.y=.8
    const ground=(x,z)=>.16*x-.13*z
    n.position.y=ground(n.position.x,n.position.z)
    n.userData.poseRam(4,false,6,ground)
    for(const w of wheels){
      close(w.rotation.x,1)
      const p=new T.Vector3(0,-.335,0).applyQuaternion(n.userData.mount.quaternion)
      const hub=w.getWorldPosition(new T.Vector3())
      p.applyQuaternion(n.quaternion).add(hub)
      close(p.y,ground(p.x,p.z),.005)
    }
  })
}
test('ram geometry batches by material without sharing poses or team colours',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,100)
  camera.position.set(0,0,10)
  camera.updateMatrixWorld()
  const crowd=mountCrowd(scene)
  const roots=Array.from({length:5},(_,i)=>ramModel('ram',i?0xbe3712:0x124487))
  scene.add(...roots)
  const [a,b]=roots
  a.userData.poseRam(10,false,0)
  assert.notEqual(a.getObjectByName('beam').position.z,b.getObjectByName('beam').position.z)
  const team=(n,color)=>{
    let painted=0
    n.traverse(p=>{if(p.material?.color.getHex()===color)painted++})
    return painted
  }
  assert.ok(team(a,0x124487)&&team(b,0xbe3712))
  assert.equal(team(a,0xbe3712),0)
  scene.updateMatrixWorld()
  const before=triangles(a)
  crowd.prepare(roots.map(n=>n.userData.mount),camera)
  assert.ok(scene.children.some(p=>p.isInstancedMesh&&p.count>=5))
  assert.ok(triangles(a)<before)
  crowd.restore()
  assert.equal(triangles(a),before)
})
