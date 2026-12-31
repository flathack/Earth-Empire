import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {farmModel} from '../web/farm.js'
import {footprint} from '../web/construction.js'
import {constructionDepth} from '../web/camera.js'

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
  const radius=footprint({type:'farm'})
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

test('granary steps and doorway admit an adult beneath every roof',()=>{
  for(const epoch of [3,6,9,12]){
    const store=farmModel('granary',epoch)
    store.updateMatrixWorld(true)
    assert.ok(new T.Box3().setFromObject(store,true).max.y<=constructionDepth('granary'))
    for(const x of [-.42,-.18,.18,.42]){
      for(const [z,y] of [[1.45,.16],[1.31,.32]]){
        const ray=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0))
        assert.ok(Math.abs(ray.intersectObject(store)[0].point.y-y)<.001)
      }
      for(let j=0;j<=21;j++){
        const ray=new T.Raycaster(new T.Vector3(x,.33+j*.1,1.8),new T.Vector3(0,0,-1))
        const hit=ray.intersectObject(store)[0]
        assert.ok(hit.point.z>1.2&&hit.point.z<1.28)
      }
    }
  }
})

test('farm workers have a clear central area and an open approach between rows',()=>{
  for(const epoch of [3,6,9,12]){
    const farm=farmModel('farm',epoch)
    const plants=farm.children.slice(1)
    for(const mesh of plants){
      const p=mesh.geometry.attributes.position
      for(let i=0;i<p.count;i++){
        assert.ok(Math.hypot(p.getX(i),p.getZ(i))>.7)
        assert.ok(Math.abs(p.getX(i))>.32)
      }
    }
    for(const z of [-1.5,1.5])for(const x of [-.3,0,.3]){
      const ray=new T.Raycaster(new T.Vector3(x,.45,z),new T.Vector3(0,0,-Math.sign(z)),0,1.5)
      assert.equal(ray.intersectObjects(plants).length,0)
    }
  }
})
