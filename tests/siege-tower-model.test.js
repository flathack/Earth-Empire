import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {siegeTowerModel} from '../web/siege-tower-model.js'
import {mountCrowd} from '../web/mount-crowd.js'

const close=(a,b,tolerance=.00001)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b)
function triangles(root){
  let count=0
  root.traverseVisible(p=>{
    if(!p.isMesh)return
    assert.ok(p.castShadow&&p.receiveShadow)
    count+=p.geometry.index.count/3
  })
  return count
}
for(const unit of ['siege-tower','heavy-siege-tower']){
  test(unit+' bridge stays on its hinge and both cables follow the eyes at every detail level',()=>{
    const root=siegeTowerModel(unit,0x114422)
    const {mount,poseTower}=root.userData
    const bridge=mount.getObjectByName('tower-bridge')
    const lines=mount.children.filter(n=>n.name==='tower-line')
    assert.equal(lines.length,2)
    const drum=mount.getObjectByName('tower-winch')
    const hinge=bridge.getWorldPosition(new T.Vector3())
    const costs=[]
    for(const distance of [4,36,90]){
      poseTower(distance,false,undefined,1,false)
      costs.push(triangles(root))
      const bounds=new T.Box3().setFromObject(root)
      close(bounds.min.y,0)
      assert.ok(bounds.max.z<.61)
      assert.equal(bounds.max.y>6,unit==='heavy-siege-tower')
      assert.ok(bounds.max.y>5.7&&bounds.max.y<6.5)
      close(bridge.rotation.x,-Math.PI/2)
      close(drum.rotation.x,0)
      for(let i=0;i<34;i++){
        poseTower(distance,false,undefined,.02,true)
        close(bridge.getWorldPosition(new T.Vector3()).distanceTo(hinge),0)
        for(const line of lines){
          const pin=bridge.localToWorld(new T.Vector3(line.position.x,.04,1.38))
          const end=line.localToWorld(new T.Vector3(0,1,0))
          close(pin.distanceTo(end),0)
        }
      }
      assert.ok(drum.rotation.x>12)
      const tip=bridge.localToWorld(new T.Vector3(0,0,1.68))
      close(tip.y,3.48)
      assert.ok(tip.z>2.0&&tip.z<2.2)
      const angle=bridge.rotation.x
      poseTower(distance,false,undefined,0,false)
      close(bridge.rotation.x,angle)
      poseTower(distance,false,undefined,.34,false)
      close(bridge.rotation.x,(angle-Math.PI/2)/2)
    }
    assert.ok(costs[0]<12000&&costs[0]>costs[1]&&costs[1]>costs[2]&&costs[2]<4000)
    poseTower(4,false)
    assert.equal(triangles(root),costs[0])
  })
  test(unit+' wheels roll with displacement, skip teleports and meet inclined terrain',()=>{
    const root=siegeTowerModel(unit,0x415623)
    const {mount,poseTower}=root.userData
    const wheels=mount.children.filter(p=>p.name==='wheel')
    assert.equal(wheels.length,4)
    root.position.x=.335
    poseTower(4,false)
    root.rotation.y=.72
    const ground=(x,z)=>.16*x-.13*z
    root.position.set(6,ground(6,4),4)
    poseTower(4,true,ground)
    for(const w of wheels){
      close(w.rotation.x,1)
      const p=new T.Vector3(0,-.335,0).applyQuaternion(mount.quaternion).applyQuaternion(root.quaternion)
      p.add(w.getWorldPosition(new T.Vector3()))
      close(p.y,ground(p.x,p.z),.005)
    }
  })
}
test('tower geometry instances across teams without sharing paint or bridge pose',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,100)
  camera.position.set(0,1,10)
  camera.updateMatrixWorld()
  const crowd=mountCrowd(scene)
  const roots=Array.from({length:5},(_,i)=>siegeTowerModel('siege-tower',i?0xbe3712:0x124487))
  scene.add(...roots)
  const [a,b]=roots
  a.userData.poseTower(10,false,undefined,1,true)
  assert.notEqual(a.getObjectByName('tower-bridge').rotation.x,b.getObjectByName('tower-bridge').rotation.x)
  const painted=(n,color)=>{
    let count=0
    n.traverse(p=>{if(p.material?.color.getHex()===color)count++})
    return count
  }
  assert.ok(painted(a,0x124487)&&painted(b,0xbe3712))
  assert.equal(painted(a,0xbe3712),0)
  scene.updateMatrixWorld()
  const before=triangles(a)
  crowd.prepare(roots.map(n=>n.userData.mount),camera)
  assert.ok(scene.children.some(p=>p.isInstancedMesh&&p.count>=5))
  assert.ok(triangles(a)<before)
  crowd.restore()
  assert.equal(triangles(a),before)
})
