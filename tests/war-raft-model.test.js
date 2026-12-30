import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {fishingModel,fishingPose} from '../web/fishing.js'
import {releaseRig} from '../web/rig.js'

const team=0x4398cc
const boat={id:7,type:'boat',warRaft:true}
const raft=()=>fishingModel('boat',team,false,0,2,true)

test('war raft has an independent armed deck, stable waterline and three visible meshes',()=>{
  const root=raft(),rig=root.children[0]
  assert.equal(rig.name,'war-raft')
  assert.equal(root.userData.rider.userData.gear,'sling')
  assert.equal(root.userData.rider.parent,rig)
  assert.ok(!fishingModel('boat',team,false,0,2).getObjectByName('war-raft'))
  assert.ok(!fishingModel('boat',team,true,0,2).getObjectByName('war-raft'))
  fishingPose(root,boat,1,12)
  const box=new T.Box3().setFromObject(root)
  assert.ok(box.min.y<-.32&&box.min.y>-.6&&box.max.y>1.8)
  assert.ok(box.min.z<-1.5&&box.max.z>1.5)
  let draws=0
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh)return
    draws++
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    for(const a of Object.values(mesh.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
  })
  assert.equal(draws,3)
  releaseRig(root)
})

test('war raft crew can aim, change detail and be released without affecting a twin',()=>{
  const a=raft(),b=raft(),crew=a.userData.rider
  assert.equal(a.children[0].children[0].geometry,b.children[0].children[0].geometry)
  const skin=crew.getObjectByName('figure'),other=b.userData.rider.getObjectByName('figure')
  assert.notEqual(skin.skeleton,other.skeleton)
  fishingPose(a,boat,.25,9)
  const near=skin.geometry
  const rest=crew.children[2].quaternion.clone()
  fishingPose(a,{...boat,order:{type:'attack'}},.25,9)
  assert.ok(crew.children[2].quaternion.angleTo(rest)>.1)
  fishingPose(a,boat,2,70)
  assert.ok(skin.geometry.attributes.position.count<near.attributes.position.count)
  assert.equal(b.children[0].position.y,0)
  releaseRig(a)
  assert.ok(!crew.getObjectByName('figure'))
  assert.equal(b.getObjectByName('figure'),other)
  releaseRig(b)
})
