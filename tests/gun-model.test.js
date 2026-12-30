import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {gunModel} from '../web/gun-model.js'
import {fireEffects} from '../web/fire.js'

const units=['basilisk','serpentine','howitzer','paladin','culverin','bronze-cannon','bombard','artillery','colossus','at-57','at-120','thor','hercules']
const world=n=>n.getWorldPosition(new T.Vector3())
function triangles(root){
  let count=0
  root.traverseVisible(p=>{
    if(!p.isMesh)return
    assert.ok(p.castShadow&&p.receiveShadow)
    count+=p.geometry.index.count/3
  })
  return count
}
for(const unit of units)test(unit+' maintains wheel contact and restores its muzzle after recoil at every LOD',()=>{
  const root=gunModel(unit,0x3569dd),other=gunModel(unit,0x984000)
  const {poseGun,mount,releasePoint}=root.userData
  const muzzle=root.getObjectByName('muzzle')
  assert.ok(releasePoint.z>1&&releasePoint.y>.8)
  const costs=[]
  for(const distance of [4,36,90]){
    poseGun(distance,false,0)
    costs.push(triangles(root))
    assert.ok(world(muzzle).distanceTo(releasePoint)<1e-6)
    poseGun(distance,false,.72)
    const kick=world(muzzle)
    assert.ok(kick.z<releasePoint.z-.03)
    assert.ok(world(other.getObjectByName('muzzle')).distanceTo(releasePoint)<1e-6)
    poseGun(distance,false,3)
    const mid=world(muzzle).z
    assert.ok(mid>kick.z&&mid<releasePoint.z)
    poseGun(distance,false,6)
    assert.ok(world(muzzle).distanceTo(releasePoint)<1e-6)
    poseGun(distance,false,.72)
    assert.ok(world(muzzle).distanceTo(kick)<1e-6)
  }
  assert.ok(costs[0]<10000&&costs[0]>costs[1]&&costs[1]>costs[2])
  const wheels=mount.children.filter(n=>n.name==='wheel')
  assert.ok([2,4,6].includes(wheels.length))
  const radius=wheels[0].position.y,ground=(x,z)=>x*.12+z*.09
  root.position.set(0,ground(0,radius),radius)
  root.rotation.y=.35
  poseGun(4,false,6,ground)
  for(const wheel of wheels){
    assert.ok(Math.abs(wheel.rotation.x-1)<1e-6)
    const p=mount.localToWorld(wheel.position.clone().sub(new T.Vector3(0,radius,0)))
    assert.ok(Math.abs(p.y-ground(p.x,p.z))<.005)
  }
})

test('fixed gun launches, direct shots, smoke and trails remain bound to visible events',()=>{
  const scene=new T.Scene(),show=fireEffects(scene,()=>0)
  const target=new T.Group()
  for(const unit of ['thor','basilisk','artillery','colossus','at-57']){
    const source=gunModel(unit,0x3569dd),nodes=new Map([[1,source],[2,target]])
    const delay=unit!=='at-57'
    source.userData.shot={tick:5,time:500,target:2,...(delay?{sx:0,sz:0,x:0,z:10,flight:6}:{})}
    target.position.z=10
    show(nodes,500,5)
    const trace=scene.children.find(c=>c.isMesh&&c.visible)
    assert.ok(trace.position.distanceTo(source.userData.releasePoint)<1e-6)
    assert.ok(scene.children.some(n=>n.isSprite&&n.visible))
    target.position.x=9
    source.position.x=3
    if(delay){
      show(nodes,800,8)
      assert.equal(trace.position.x,0)
      assert.ok(trace.position.z>5)
      if(unit==='thor')assert.ok(scene.children.filter(n=>n.isSprite&&n.visible).length>=5)
    }
    nodes.delete(2)
    show(nodes,800,8)
    assert.ok(scene.children.every(n=>!n.visible))
    nodes.set(2,target)
    show(nodes,1200,12)
    assert.ok(scene.children.every(n=>!n.visible))
  }
})
