import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {launcherModel} from '../web/launcher-model.js'
import {mountCrowd} from '../web/mount-crowd.js'

const close=(a,b,tolerance=.00001)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b)
const world=node=>node.getWorldPosition(new T.Vector3())
function triangles(root){
  let count=0
  root.traverseVisible(p=>{
    if(!p.isMesh)return
    assert.ok(p.castShadow&&p.receiveShadow)
    count+=(p.geometry.index?.count??p.geometry.attributes.position.count)/3
  })
  return count
}
for(const [unit,cycle] of [['catapult',16],['trebuchet',16],['stone-thrower',20],['ballista',20]]){
  test(unit+' releases at the projectile origin and reloads deterministically at all LODs',()=>{
    const root=launcherModel(unit,0x145bbc)
    const {poseLauncher,releasePoint,launcherId}=root.userData
    const load=root.getObjectByName('load'),ready=world(load)
    assert.equal(launcherId,unit)
    assert.ok(load.visible)
    close(releasePoint.x,0)
    assert.ok(releasePoint.y>1.2)
    assert.ok(ready.distanceTo(releasePoint)>.9)
    const costs=[]
    for(const d of [5,36,90]){
      poseLauncher(d,false,cycle)
      costs.push(triangles(root))
      for(const ticks of [0,cycle*.1,cycle*.5,cycle*.88,cycle*.9,cycle,0]){
        poseLauncher(d,false,ticks)
        assert.equal(load.visible,ticks>=cycle*.89)
        const p=world(load)
        if(ticks===0)close(p.distanceTo(releasePoint),0)
        if(ticks===cycle*.1)assert.ok(p.z>releasePoint.z)
        if(ticks===cycle*.5){
          const axis=unit==='ballista'?'z':'y'
          assert.ok(p[axis]>ready[axis]&&p[axis]<releasePoint[axis])
        }
        if(load.visible)close(p.distanceTo(ready),0)
        if(unit==='trebuchet'){
          const q=root.getObjectByName('weight').getWorldQuaternion(new T.Quaternion())
          close(q.angleTo(new T.Quaternion()),0)
        }
        if(unit==='ballista'){
          for(const s of [-1,1]){
            const limb=root.getObjectByName('limb'+s),string=root.getObjectByName('string'+s)
            const tip=limb.localToWorld(new T.Vector3(.728*s,0,0))
            close(tip.distanceTo(string.localToWorld(new T.Vector3(.5,0,0))),0)
            close(world(root.getObjectByName('sled')).distanceTo(string.localToWorld(new T.Vector3(-.5,0,0))),0)
          }
        }
      }
    }
    assert.ok(costs[0]<10000&&costs[0]>costs[1]&&costs[1]>costs[2])
    poseLauncher(5,false,cycle)
    assert.equal(triangles(root),costs[0])
  })
  test(unit+' follows uneven ground with four rolling wheels',()=>{
    const root=launcherModel(unit,0x145bbc)
    const {mount,poseLauncher}=root.userData
    const ground=(x,z)=>.16*x-.13*z
    root.position.set(0,ground(0,.335),.335)
    root.rotation.y=.8
    poseLauncher(5,false,0,ground)
    const wheels=mount.children.filter(n=>n.name==='wheel')
    assert.equal(wheels.length,4)
    for(const wheel of wheels){
      close(wheel.rotation.x,1)
      const foot=mount.localToWorld(wheel.position.clone().sub(new T.Vector3(0,.335,0)))
      close(foot.y,ground(foot.x,foot.z),.005)
    }
  })
}
test('batching preserves team paint and independent siege poses',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,100)
  camera.position.set(0,0,10)
  camera.updateMatrixWorld()
  const crowd=mountCrowd(scene)
  const roots=Array.from({length:5},(_,i)=>launcherModel('catapult',i?0xbe3712:0x124487))
  scene.add(...roots)
  const [a,b]=roots
  a.userData.poseLauncher(10,false,0)
  assert.ok(!a.getObjectByName('load').visible&&b.getObjectByName('load').visible)
  const colors=node=>{
    const values=new Set()
    node.traverse(p=>{if(p.isMesh)values.add(p.material.color.getHex())})
    return values
  }
  assert.ok(colors(a).has(0x124487)&&colors(b).has(0xbe3712)&&!colors(a).has(0xbe3712))
  scene.updateMatrixWorld()
  const before=triangles(a)
  crowd.prepare(roots.map(n=>n.userData.mount),camera)
  assert.ok(scene.children.some(p=>p.isInstancedMesh&&p.count>=5))
  assert.ok(triangles(a)<before)
  crowd.restore()
  assert.equal(triangles(a),before)
})
