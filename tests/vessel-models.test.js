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
    const positions=node.geometry.attributes.position.array
    vertices+=positions.length/3
    for(const value of positions)hash=Math.imul(hash^Math.round((value+10)*1e4),16777619)>>>0
  })
  return {hash:hash.toString(16),meshes,vertices}
}

function bounds(model){
  model.updateMatrixWorld(true)
  const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3())
  return {box,size}
}

test('boat refit levels use distinct finite models and keep the transport unchanged',()=>{
  const team=0x4398cc
  const models=Array.from({length:5},(_,level)=>fishingModel('boat',team,false,level))
  const signatures=models.map(digest)
  assert.equal(new Set(signatures.map(row=>row.hash)).size,5)
  assert.ok(signatures.every(row=>row.meshes>=3&&row.vertices>2000))
  for(const [level,model] of models.entries()){
    const {box,size}=bounds(model)
    assert.ok(box.min.toArray().every(Number.isFinite)&&box.max.toArray().every(Number.isFinite),`level ${level}`)
    assert.ok(size.z>2.85&&size.z<3,`level ${level} length ${size.z}`)
    assert.ok(size.y>1.05,`level ${level} height ${size.y}`)
    model.traverse(node=>{
      if(!node.isMesh)return
      assert.equal(node.castShadow,true,`level ${level} shadow`)
      assert.equal(node.receiveShadow,true,`level ${level} shadow receive`)
      for(const value of node.geometry.attributes.position.array)assert.ok(Number.isFinite(value))
    })
    const pose=fishingModel('boat',team,false,level)
    fishingPose(pose,{type:'boat',id:3},1.25)
    assert.ok(Number.isFinite(pose.children[0].position.y))
  }
  assert.ok(bounds(models[2]).size.y>bounds(models[1]).size.y)
  assert.ok(bounds(models[3]).size.x<bounds(models[0]).size.x)
  assert.ok(bounds(models[4]).size.y>bounds(models[3]).size.y)
  assert.deepEqual(digest(fishingModel('boat',team,true,4)),digest(fishingModel('boat',team,true,0)))
  assert.deepEqual(digest(fishingModel('boat',team,false,99)),digest(models[4]))
  assert.deepEqual(digest(fishingModel('boat',team,false,-2)),digest(models[0]))
  assert.deepEqual(digest(fishingModel('boat',team,false,1.5)),digest(models[0]))
})

test('each refit keeps a team-coloured marker and returns independent scene nodes',()=>{
  for(const team of [0x4398cc,0xd85b3f]){
    const color=new T.Color(team)
    for(let level=0;level<=4;level++){
      const first=fishingModel('boat',team,false,level),second=fishingModel('boat',team,false,level)
      assert.notEqual(first,second)
      assert.notEqual(first.children[0],second.children[0])
      let marked=false
      first.traverse(node=>{
        if(!node.isMesh||!node.geometry.attributes.color)return
        const values=node.geometry.attributes.color.array
        for(let i=0;i<values.length;i+=3)
          if(Math.abs(values[i]-color.r)<1e-6&&Math.abs(values[i+1]-color.g)<1e-6&&
            Math.abs(values[i+2]-color.b)<1e-6)marked=true
      })
      assert.equal(marked,true,`team marker at level ${level}`)
    }
  }
})
