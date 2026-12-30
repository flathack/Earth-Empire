import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {ramModel} from '../web/ram-model.js'
import {ramWreck} from '../web/ram-wreck.js'

const poseOf=root=>root.children.map(n=>[n.name,...n.position,...n.quaternion])
const almost=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b)

for(const unit of ['ram','heavy-ram']){
  const heavy=unit==='heavy-ram'
  test(unit+' breaks along the live beam and preserves all four hub poses on sloping terrain',()=>{
    const node=ramModel(unit,0x443399)
    node.position.set(1,.08,0)
    node.userData.poseRam(8,false,0,(x,z)=>.08*x+.12*z)
    const body=node.userData.mount
    const before=poseOf(body)
    const {root}=ramWreck(node)
    assert.deepEqual(poseOf(body),before)
    assert.ok(root.position.equals(body.position))
    assert.ok(root.quaternion.equals(body.quaternion))
    const hubs=body.children.filter(p=>p.name==='wheel')
    const rims=root.children.filter(p=>p.name==='rim')
    assert.equal(rims.length,4)
    for(const [i,p] of rims.entries()){
      assert.ok(p.position.equals(hubs[i].position))
      assert.ok(p.quaternion.equals(hubs[i].quaternion))
    }
    const beam=body.getObjectByName('beam')
    const head=root.getObjectByName('ram-head'),tail=root.getObjectByName('ram-tail')
    almost(head.position.y,beam.position.y)
    almost(tail.position.y,beam.position.y)
    almost((head.position.z+tail.position.z)/2,beam.position.z)
    assert.equal(root.children.filter(p=>p.name==='roof').length,heavy?2:0)
    assert.equal(root.children.filter(p=>p.name==='splinter').length,10)
  })

  test(unit+' fragments are independently seekable with bounded geometry and stable resting poses',()=>{
    const node=ramModel(unit,0x223355)
    node.userData.id=37
    const a=ramWreck(node),b=ramWreck(node)
    assert.ok(a.root.children.length<=28)
    let triangles=0
    for(const [i,p] of a.root.children.entries()){
      assert.ok(p.castShadow&&p.receiveShadow)
      assert.equal(p.geometry,b.root.children[i].geometry)
      assert.equal(p.material,b.root.children[i].material)
      triangles+=p.geometry.index.count/3
      for(const attr of Object.values(p.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
    }
    assert.ok(triangles<=4000)
    const initial=poseOf(a.root)
    for(let i=0;i<60;i++){
      a.pose(i*.02)
      const bounds=new T.Box3().setFromObject(a.root,true)
      assert.ok(bounds.min.y>=-.01&&bounds.max.y<2.3)
    }
    assert.deepEqual(poseOf(b.root),initial)
    const settled=poseOf(a.root)
    assert.ok(new T.Box3().setFromObject(a.root,true).max.y<.72)
    a.pose(5.5)
    assert.deepEqual(poseOf(a.root),settled)
    a.pose(.23)
    b.pose(.23)
    assert.deepEqual(poseOf(a.root),poseOf(b.root))
    assert.notDeepEqual(poseOf(a.root),settled)
    a.pose(-1)
    assert.deepEqual(poseOf(a.root),initial)
  })
}
