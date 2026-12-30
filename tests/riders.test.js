import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {mountedFigure,isMounted} from '../web/mounts.js'
import {cavalry} from '../web/stable.js'
import {detail,pose} from '../web/people.js'
import {releaseRig} from '../web/rig.js'

function triangles(root){
  let n=0
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh)return
    n+=(mesh.geometry.index??mesh.geometry.attributes.position).count/3
  })
  return n
}

for(const unit of cavalry)test(unit.id+' has articulated melee equipment, a planted mount and three detail levels',()=>{
  assert.ok(isMounted(unit.id))
  const team=0x284d85
  const root=mountedFigure(unit.id,team,1,unit.from)
  const {mount,rider,seat}=root.userData
  const heavy=unit.id==='war-elephant'
  assert.equal(heavy,!seat.seated)
  assert.equal(mount.userData.legs.length,4)
  assert.ok(mount.userData.legs.every(leg=>leg.heavy===heavy))
  assert.equal(rider.userData.gear,unit.gear)
  const terrain=(x,z)=>.16*x-.13*z
  const soldier={id:1,type:'soldier',order:{type:'attack'}}
  const shield=rider.children[2].children[0].children[0].children[0]
  assert.equal(!!shield,!unit.id.endsWith('cuirassier'))
  const weapon=rider.children[2].children[1].children[0].children[0]
  const axis=()=>new T.Vector3(0,1,0).transformDirection(weapon.matrixWorld)
    .applyQuaternion(rider.getWorldQuaternion(new T.Quaternion()).invert())
  let hasLivery=false
  mount.traverse(mesh=>{
    if(mesh.isMesh&&mesh.material.color.getHex()===team)hasLivery=true
  })
  assert.ok(hasLivery)
  const counts=[]
  for(const distance of [4,34,72]){
    detail(root,distance)
    pose(root,soldier,0,false,terrain)
    root.updateMatrixWorld(true)
    assert.ok(axis().y>.8)
    counts.push(triangles(mount))
    pose(root,soldier,200,false,terrain)
    root.updateMatrixWorld(true)
    const impact=axis()
    assert.ok(impact.z>.8&&impact.y<0)
    for(const leg of mount.userData.legs){
      const sole=leg.foot.localToWorld(new T.Vector3(0,-leg.ankle,.03))
      assert.ok(Math.abs(sole.y-terrain(sole.x,sole.z))<1e-7)
    }
    root.traverseVisible(mesh=>{
      assert.ok(mesh.matrixWorld.elements.every(Number.isFinite))
      if(mesh.isMesh)assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    })
  }
  assert.ok(counts[0]>counts[1]&&counts[1]>counts[2],counts.join(' / '))
  releaseRig(root)
  assert.ok(!rider.getObjectByName('figure'))
})
