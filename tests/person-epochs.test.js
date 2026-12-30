import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {person,pose,detail} from '../web/people.js'
import {mountedFigure} from '../web/mounts.js'
import {releaseRig} from '../web/rig.js'
import {inventory} from '../tools/check-models.mjs'
import {roster} from '../web/infantry.js'
import {archery} from '../web/archery.js'
import {cavalry} from '../web/stable.js'

const gear=new Map()
for(const profile of ['EE','AoC'])for(const unit of roster(profile))gear.set(unit.id,unit.gear)
for(const unit of [...archery,...cavalry])gear.set(unit.id,unit.gear)
for(const id of ['priest','prophet','villager'])gear.set(id,'spear')
const civilian=new Set(['priest','prophet','villager'])

function skin(root){
  const visible=[]
  root.traverseVisible(node=>{if(node.isMesh)visible.push(node)})
  assert.equal(visible.length,1)
  assert.ok(visible[0].isSkinnedMesh)
  return visible[0]
}
function digest(root){
  const g=skin(root).geometry
  const p=g.attributes.position,c=g.attributes.color,s=g.attributes.skinIndex
  let hash=2166136261
  for(let i=0;i<p.count;i+=Math.max(1,Math.floor(p.count/29))){
    hash=Math.imul(hash^Math.round((p.getX(i)+p.getY(i)*3+p.getZ(i)*5+10)*1e4),16777619)>>>0
    hash=Math.imul(hash^Math.round((c.getX(i)+c.getY(i)*3+c.getZ(i)*5)*1e4),16777619)>>>0
    hash=Math.imul(hash^s.getX(i),16777619)>>>0
  }
  return {hash:hash.toString(16),vertices:p.count,index:g.index.count}
}
function colorDigest(root){
  const c=skin(root).geometry.attributes.color
  let hash=2166136261
  for(let i=0;i<c.count;i++)
    hash=Math.imul(hash^Math.round((c.getX(i)+c.getY(i)*3+c.getZ(i)*5)*1e4),16777619)>>>0
  return hash
}

const objects=inventory('EE').objects.filter(o=>o.kind==='unit'&&o.family==='person')
test('every person object has four distinct epoch styles with finite posed geometry',()=>{
  assert.ok(objects.length>=44)
  for(const object of objects){
    assert.ok(gear.has(object.id),'gear for '+object.id)
    const soldier=!civilian.has(object.id)
    const signatures=[]
    for(const epoch of [3,6,9,12]){
      const root=person(soldier,0x4398cc,1,gear.get(object.id),object.id,epoch)
      const types=object.id==='villager'?'villager':object.id==='priest'||object.id==='prophet'?object.id:'soldier'
      pose(root,{id:1,type:types},0,false)
      root.updateMatrixWorld(true)
      const box=new T.Box3().setFromObject(root,true)
      assert.ok(box.min.y>-.02&&box.min.y<.02,object.id+' grounded '+epoch)
      assert.ok(box.max.y>1.6&&box.max.y<(object.id==='war-elephant'?3.85:object.id==='knight'?3.55:3.3),object.id+' height '+epoch+' '+box.max.y)
      signatures.push(digest(root))
      for(const moving of [false,true]){
        pose(root,{id:1,type:types,order:{type:'attack'}},250,moving)
        root.updateMatrixWorld(true)
        root.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite),object.id))
      }
      releaseRig(root)
    }
    assert.equal(new Set(signatures.map(row=>row.hash)).size,4,object.id)
    assert.ok(signatures.every(row=>row.vertices>1500&&row.index>0),object.id)
  }
})

test('person epoch styles preserve team distinction, LOD and mounted riders',()=>{
  for(const [soldier,id,unit] of [[false,'villager','spear'],[true,'spearman','spear'],[true,'marine','rifle'],[false,'priest','spear']]){
    for(const epoch of [3,6,9,12]){
      const blue=person(soldier,0x4398cc,1,unit,id,epoch),red=person(soldier,0xd85b3f,1,unit,id,epoch)
      assert.notEqual(colorDigest(blue),colorDigest(red),id+' '+epoch+' team')
      releaseRig(blue);releaseRig(red)
    }
  }
  const lodHashes=[]
  for(const epoch of [3,6,9,12]){
    const lod=person(true,0x4398cc,2,'pike','pikeman',epoch)
    detail(lod,12)
    const near=skin(lod).geometry.attributes.position.count
    const nearHash=digest(lod).hash
    detail(lod,70)
    const far=skin(lod).geometry.attributes.position.count
    assert.ok(near>far,'LOD '+epoch)
    const farHash=digest(lod).hash
    assert.notEqual(nearHash,farHash)
    lodHashes.push(nearHash)
    detail(lod,20)
    assert.ok(skin(lod).geometry.attributes.position.count>far)
    releaseRig(lod)
  }
  assert.equal(new Set(lodHashes).size,4)
  for(const epoch of [3,6,9,12]){
    const wrapper=mountedFigure('cavalry-archer',0x4398cc,3,epoch)
    const rider=wrapper.userData.rider
    assert.ok(rider)
    skin(rider)
    pose(wrapper,{id:3,type:'soldier'},100,true)
    wrapper.updateMatrixWorld(true)
    wrapper.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite)))
    releaseRig(wrapper)
  }
  const riders=[3,6,9,12].map(epoch=>{
    const wrapper=mountedFigure('cavalry-archer',0x4398cc,3,epoch)
    const value=digest(wrapper.userData.rider).hash
    releaseRig(wrapper)
    return value
  })
  assert.equal(new Set(riders).size,4)
})
