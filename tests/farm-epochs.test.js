import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {farmModel} from '../web/farm.js'
import {footprint} from '../web/construction.js'

function digest(model){
  model.updateMatrixWorld(true)
  let hash=2166136261,meshes=0,vertices=0
  const names=[]
  model.traverse(node=>{
    if(!node.isMesh)return
    meshes++
    names.push(node.name||'mesh')
    const p=node.geometry.attributes.position.array
    vertices+=p.length/3
    for(const value of p)hash=Math.imul(hash^Math.round((value+10)*1e4),16777619)>>>0
    const c=node.geometry.attributes.color
    if(c)for(let i=0;i<c.count;i+=Math.max(1,Math.floor(c.count/17)))
      hash=Math.imul(hash^Math.round(c.getX(i)*1e4),16777619)>>>0
  })
  const box=new T.Box3().setFromObject(model)
  return {hash:hash.toString(16),meshes,vertices,names:names.join(','),maxY:+box.max.y.toFixed(2),minY:+box.min.y.toFixed(2)}
}

test('granary epochs give four distinct finite styles within the footprint',()=>{
  const models=[3,6,9,12].map(epoch=>farmModel('granary',epoch))
  const signatures=models.map(digest)
  assert.equal(new Set(signatures.map(row=>row.hash)).size,4)
  assert.ok(signatures.every(row=>row.meshes===2&&row.vertices>5000))
  assert.ok(new Set(signatures.map(row=>row.maxY)).size===4)
  const limit=footprint({type:'granary'})
  for(const model of models){
    assert.ok(model.isGroup)
    assert.equal(model.children.length,2)
    for(const mesh of model.children){
      assert.equal(mesh.castShadow,true)
      assert.equal(mesh.receiveShadow,true)
      assert.ok(mesh.material.isMeshStandardMaterial)
      assert.ok(mesh.material.map&&mesh.material.bumpMap)
      const {position,uv,normal}=mesh.geometry.attributes
      assert.ok(uv.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
      for(let i=0;i<position.count;i++){
        assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=limit+.001)
        assert.ok(Number.isFinite(position.getY(i)))
      }
    }
  }
  assert.deepEqual(digest(farmModel('granary',4)),digest(farmModel('granary',5)))
  assert.deepEqual(digest(farmModel('granary',15)),digest(farmModel('granary',12)))
})

test('field epochs distinguish structures, crop heights and cache keys',()=>{
  const models=[3,6,9,12].map(epoch=>farmModel('farm',epoch))
  const signatures=models.map(digest)
  assert.equal(new Set(signatures.map(row=>row.hash)).size,4)
  assert.equal(signatures[0].meshes,2)
  assert.ok(signatures.slice(1).every(row=>row.meshes===3&&row.names.endsWith('detail')))
  assert.ok(signatures.every(row=>row.vertices>20000&&row.minY>=-.05&&row.minY<=.02))
  assert.ok(signatures[1].maxY>1.4&&signatures[2].maxY>2.1&&signatures[3].maxY>1.7)
  const radius=2.27
  for(const model of models){
    for(const mesh of model.children){
      assert.equal(mesh.castShadow,true)
      assert.equal(mesh.receiveShadow,true)
      const {position,normal}=mesh.geometry.attributes
      assert.ok(normal.array.every(Number.isFinite))
      for(let i=0;i<position.count;i++){
        assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=radius)
        assert.ok(Number.isFinite(position.getY(i)))
      }
    }
  }
  assert.deepEqual(digest(farmModel('farm',4)),digest(farmModel('farm',5)))
  assert.deepEqual(digest(farmModel('farm',15)),digest(farmModel('farm',12)))
  assert.throws(()=>farmModel('house',3),/Unsupported farm model/)
})

test('farm epoch copies do not leak construction changes',()=>{
  for(const type of ['granary','farm'])for(const epoch of [3,6,9,12]){
    const a=farmModel(type,epoch),b=farmModel(type,epoch)
    assert.notEqual(a,b)
    a.scale.y=.25
    assert.equal(b.scale.y,1)
  }
})
