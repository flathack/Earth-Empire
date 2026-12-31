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

for(const unit of cavalry)test(unit.id+' has articulated equipment, a planted mount and three detail levels',()=>{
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
  assert.equal(!!shield,!unit.id.endsWith('cuirassier')&&unit.gear!=='musket')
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
    pose(root,{...soldier,order:null},0,false,terrain)
    root.updateMatrixWorld(true)
    if(heavy)assert.ok(axis().z>.97&&axis().y>.19&&axis().y<.22)
    else assert.ok(axis().y>(unit.gear==='musket'?.78:.8))
    counts.push(triangles(mount))
    pose(root,soldier,200,false,terrain,{time:200,cycle:400})
    root.updateMatrixWorld(true)
    const impact=axis()
    assert.ok(impact.z>.8)
    if(!rider.userData.mountedShooter)assert.ok(impact.y<0)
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

for(const unit of ['persian-cavalry','carabineer','dragoon'])test(unit+' follows confirmed shots and reconstructs a seek',()=>{
  const root=mountedFigure(unit,0x346ab6,2,unit==='dragoon'?9:unit==='carabineer'?7:5)
  const body=root.userData.rider.children[2]
  const [left,right]=body.children
  const weapon=right.children[0].children[0]
  const throwing=unit==='persian-cavalry'
  const cycle=throwing?400:unit==='carabineer'?1000:600
  const shot={time:123,cycle}
  const sample=phase=>{
    pose(root,{id:2,type:'soldier',order:{type:'attack'}},shot.time+phase*cycle,false,undefined,shot)
    root.updateMatrixWorld(true)
    assert.ok(weapon.matrixWorld.elements.every(Number.isFinite))
    if(!throwing){
      const support=weapon.localToWorld(new T.Vector3(0,.248,0))
      const palm=left.children[0].localToWorld(new T.Vector3(0,-.329,0))
      assert.ok(support.distanceTo(palm)<1e-5)
    }
    return weapon.matrixWorld.clone()
  }
  const impact=sample(0)
  assert.equal(weapon.scale.y,throwing?.0001:1)
  assert.ok(!impact.equals(sample(.05)))
  const after=sample(.26)
  for(let i=0;i<101;i++)sample(i/100)
  assert.equal(weapon.scale.y,1)
  assert.ok(sample(.26).equals(after))
  assert.ok(impact.equals(sample(0)))
  releaseRig(root)
})
