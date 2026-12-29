import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {wreckModel,wrecks} from '../web/wrecks.js'
import {fullyVisible} from '../web/model-key.js'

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

test('every vessel level and the transport have distinct finite wreck models',()=>{
  const models=[[false,0],[false,1],[false,2],[false,3],[false,4],[true,0]].map(([transport,level])=>wreckModel(transport,level))
  const signatures=models.map(digest)
  assert.equal(new Set(signatures.map(s=>s.hash)).size,6)
  assert.ok(signatures.every(s=>s.meshes===2&&s.vertices>2000))
  for(const model of models){
    const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3())
    assert.ok(box.min.toArray().every(Number.isFinite)&&box.max.toArray().every(Number.isFinite))
    assert.ok(size.x>1&&size.y>1&&size.z>2)
    model.traverse(node=>{
      if(!node.isMesh)return
      assert.equal(node.castShadow,true)
      assert.equal(node.receiveShadow,true)
      assert.ok(node.geometry.attributes.position.array.every(Number.isFinite))
    })
  }
  assert.deepEqual(digest(wreckModel(false,4)),signatures[4])
  assert.deepEqual(digest(wreckModel(true,5)),signatures[5])
  assert.deepEqual(digest(wreckModel(false,-1)),signatures[0])
})

test('wreck manager clamps entries, floats and clears them with the scene',()=>{
  const scene=new T.Scene(),layer=wrecks(scene,3)
  for(let i=0;i<6;i++)layer.add({id:i+1,x:i,z:-i*.4,y:.3,facing:i*.2,transport:i%2===1,level:i%5})
  assert.equal(layer.count(),3)
  assert.equal(scene.children.length,3)
  const first=scene.children[0]
  assert.ok(Math.abs(first.position.y-.3)<1e-9)
  layer.update(1500)
  assert.ok(Number.isFinite(first.children[0].position.y))
  layer.add({id:9,x:NaN,z:0})
  layer.add({id:10,x:0,z:0,facing:Infinity})
  assert.equal(layer.count(),3)
  layer.reset()
  assert.equal(layer.count(),0)
  assert.equal(scene.children.length,0)
})

test('wreck visibility requires the whole neighbourhood to be revealed now',()=>{
  const visible='2'.repeat(10000)
  assert.equal(fullyVisible(visible,0,0,100),true)
  assert.equal(fullyVisible(visible,20,20,448),true)
  assert.equal(fullyVisible(visible,NaN,0,100),false)
  assert.equal(fullyVisible(visible,0,0,0),false)
  assert.equal(fullyVisible(visible.slice(0,9999),0,0,100),false)
  const edge=visible.split('');edge[49*100+50]='1'
  assert.equal(fullyVisible(edge.join(''),0,0,100),false)
  assert.equal(fullyVisible(visible,0,-50,100),false)
  assert.equal(fullyVisible(visible,50,0,100),false)
  assert.equal(fullyVisible('1'.repeat(10000),0,0,100),false)
})
