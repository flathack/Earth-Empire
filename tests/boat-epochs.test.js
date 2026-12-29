import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {fishingModel,fishingPose} from '../web/fishing.js'

function digest(model){
  model.updateMatrixWorld(true)
  let hash=2166136261,meshes=0,vertices=0
  model.traverse(node=>{
    if(!node.isMesh)return
    meshes++
    const p=node.geometry.attributes.position.array
    vertices+=p.length/3
    for(const value of p)hash=Math.imul(hash^Math.round((value+10)*1e4),16777619)>>>0
  })
  const box=new T.Box3().setFromObject(model)
  return {hash:hash.toString(16),meshes,vertices,minY:+box.min.y.toFixed(2),maxY:+box.max.y.toFixed(2),minX:+box.min.x.toFixed(2),maxX:+box.max.x.toFixed(2)}
}

test('all boat refit levels get four distinct epoch styles with preserved refits',()=>{
  for(let level=0;level<=4;level++){
    const models=[3,6,9,12].map(epoch=>fishingModel('boat',0x4398cc,false,level,epoch))
    const signatures=models.map(digest)
    assert.equal(new Set(signatures.map(row=>row.hash)).size,4,'level '+level)
    assert.ok(signatures.every(row=>row.meshes>=3&&row.vertices>20000),'level '+level)
    assert.ok(signatures.every(row=>row.minY>=-.2&&row.minY<=-.1),'level '+level)
    if(level===0){
      assert.ok(signatures.every(row=>row.maxY>1.6))
      assert.ok(signatures[3].maxX>signatures[0].maxX+.15)
      assert.ok(signatures[2].maxY>=signatures[0].maxY&&signatures[2].maxX===signatures[0].maxX)
    }
    for(const model of models){
      assert.equal(model.children.length,1)
      model.traverse(node=>{
        if(!node.isMesh)return
        assert.equal(node.castShadow,true)
        assert.equal(node.receiveShadow,true)
        assert.ok(node.material.isMeshStandardMaterial)
        for(const value of node.geometry.attributes.position.array)assert.ok(Number.isFinite(value))
      })
      fishingPose(model,{type:'boat',id:level},1.25)
      assert.ok(Number.isFinite(model.children[0].position.y))
    }
  }
  for(const epoch of [3,6,9,12]){
    const hashes=Array.from({length:5},(_,level)=>digest(fishingModel('boat',0x4398cc,false,level,epoch)).hash)
    assert.equal(new Set(hashes).size,5,'refits epoch '+epoch)
  }
  assert.deepEqual(digest(fishingModel('boat',0x4398cc,false,2,4)),digest(fishingModel('boat',0x4398cc,false,2,5)))
  assert.deepEqual(digest(fishingModel('boat',0x4398cc,false,2,15)),digest(fishingModel('boat',0x4398cc,false,2,12)))
})

test('boat epoch styles keep team colour, hull materials and copies isolated',()=>{
  for(const level of [0,2,4])for(const epoch of [3,6,9,12])for(const team of [0x4398cc,0xd85b3f]){
    const model=fishingModel('boat',team,false,level,epoch),copy=fishingModel('boat',team,false,level,epoch)
    assert.notEqual(model,copy)
    assert.notEqual(model.children[0],copy.children[0])
    const color=new T.Color(team)
    let marked=false
    model.traverse(node=>{
      if(!node.isMesh||!node.geometry.attributes.color)return
      const values=node.geometry.attributes.color.array
      for(let i=0;i<values.length;i+=3)
        if(Math.abs(values[i]-color.r)<1e-6&&Math.abs(values[i+1]-color.g)<1e-6&&Math.abs(values[i+2]-color.b)<1e-6)marked=true
    })
    assert.equal(marked,true,`team marker level ${level} epoch ${epoch}`)
    copy.children[0].position.y=-1
    assert.equal(model.children[0].position.y,0)
  }
})

test('transport boat remains unchanged at epoch style zero and follows the epoch style explicitly',()=>{
  assert.deepEqual(digest(fishingModel('boat',0x4398cc,true,4,3)),digest(fishingModel('boat',0x4398cc,true,0,3)))
  const early=digest(fishingModel('boat',0x4398cc,true,0,3)),modern=digest(fishingModel('boat',0x4398cc,true,0,12))
  assert.notEqual(early.hash,modern.hash)
})
