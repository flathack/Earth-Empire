import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {houseModel} from '../web/house.js'
import {epochStyle} from '../web/epoch-style.js'

function digest(model){
  model.updateMatrixWorld(true)
  let hash=2166136261,meshes=0,vertices=0
  const materials=new Set(),names=[]
  model.traverse(node=>{
    if(!node.isMesh)return
    meshes++
    names.push(node.name)
    materials.add(node.material)
    const p=node.geometry.attributes.position.array
    vertices+=p.length/3
    for(const value of p)hash=Math.imul(hash^Math.round((value+10)*1e4),16777619)>>>0
    const c=node.geometry.attributes.color
    if(c)for(let i=0;i<c.count;i+=Math.max(1,Math.floor(c.count/17)))
      hash=Math.imul(hash^Math.round(c.getX(i)*1e4),16777619)>>>0
  })
  const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3())
  return {hash:hash.toString(16),meshes,vertices,materials:materials.size,names:names.join(','),
    size:size.toArray().map(value=>+value.toFixed(2)),minY:+box.min.y.toFixed(2),maxY:+box.max.y.toFixed(2)}
}

test('epoch styles map the ages to four periods',()=>{
  assert.deepEqual([1,3,5,6,8,9,11,12,14,15].map(epochStyle),[0,0,0,1,1,2,2,3,3,3])
  assert.equal(epochStyle(undefined),0)
  assert.equal(epochStyle(Number.NaN),0)
})

test('houses get four distinct epoch styles for every variant',()=>{
  const team=0x4398cc
  for(let variant=0;variant<3;variant++){
    const models=[3,6,9,12].map(epoch=>houseModel(team,variant,epoch))
    const signatures=models.map(digest)
    assert.equal(new Set(signatures.map(row=>row.hash)).size,4,'variant '+variant)
    assert.ok(signatures.every(row=>row.vertices>10000&&row.meshes>=2),'variant '+variant)
    const [bronze,medieval,industrial,modern]=signatures
    assert.equal(bronze.meshes,3)
    assert.equal(bronze.names,'clay,wood,reed')
    assert.equal(medieval.names,'clay,wood,reed')
    assert.equal(industrial.names,'clay,wood,reed')
    assert.equal(modern.names,'clay,wood')
    assert.ok(medieval.vertices>bronze.vertices)
    assert.ok(industrial.vertices>bronze.vertices)
    assert.notEqual(medieval.vertices,industrial.vertices)
    assert.ok(modern.vertices<bronze.vertices)
    assert.ok(medieval.maxY>bronze.maxY+0.2)
    assert.ok(industrial.maxY>medieval.maxY+0.1)
    for(const model of models){
      const box=new T.Box3().setFromObject(model)
      assert.ok(box.min.toArray().every(Number.isFinite)&&box.max.toArray().every(Number.isFinite))
      assert.ok(box.min.y<=0&&box.min.y>-.11)
      assert.ok(box.max.y>3.45&&box.max.y<4.45)
      model.traverse(node=>{
        if(!node.isMesh)return
        assert.equal(node.castShadow,true)
        assert.equal(node.receiveShadow,true)
        assert.ok(node.material.isMeshStandardMaterial)
        const {position,uv,normal}=node.geometry.attributes
        assert.ok(uv.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
        for(let i=0;i<position.count;i++)
          assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=1.65)
      })
    }
  }
  assert.equal(digest(houseModel(team,1,4)).hash,digest(houseModel(team,1,5)).hash)
  assert.equal(digest(houseModel(team,1,15)).hash,digest(houseModel(team,1,12)).hash)
})

test('epoch styles share buffers per team and separate periods and teams',()=>{
  const a=houseModel(0x4398cc,1,9),b=houseModel(0x4398cc,4,10),c=houseModel(0xc54d32,1,9),d=houseModel(0x4398cc,1,3)
  const wood=node=>node.getObjectByName('wood').geometry.attributes
  const clay=node=>node.getObjectByName('clay').geometry.attributes
  assert.equal(wood(a).position,wood(b).position)
  assert.equal(wood(a).color,wood(b).color)
  assert.equal(clay(a).color,clay(b).color)
  assert.notEqual(wood(a).position,wood(d).position)
  assert.notEqual(clay(a).position,clay(d).position)
  assert.notDeepEqual(wood(a).color.array,wood(c).color.array)
  assert.equal(houseModel(0x4398cc,1,12).getObjectByName('reed'),undefined)
})
