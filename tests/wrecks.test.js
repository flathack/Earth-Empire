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
  assert.deepEqual(digest(wreckModel(true,6)),signatures[5])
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

test('eleven naval wrecks keep hull identity, cache geometry and stay separate from civilian boats',()=>{
  const models=Array.from({length:11},(_,level)=>wreckModel(false,level,true))
  const hashes=new Set([...models,wreckModel(),wreckModel(true)].map(m=>digest(m).hash))
  assert.equal(hashes.size,13)
  for(const [level,model] of models.entries()){
    const copy=wreckModel(false,level,true)
    assert.equal(model.userData.frigateLevel,level)
    assert.equal(digest(model).meshes,1)
    assert.notEqual(copy.children[0],model.children[0])
    assert.equal(copy.children[0].children[0].geometry,model.children[0].children[0].geometry)
    model.traverse(node=>{
      if(!node.isMesh)return
      assert.ok(node.castShadow&&node.receiveShadow)
      for(const attr of Object.values(node.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
    })
    const bounds=new T.Box3().setFromObject(model)
    assert.ok(bounds.min.z< -1.4&&bounds.max.z>1.5)
    assert.ok(bounds.min.y< -.32&&bounds.max.y>.45)
  }
  assert.equal(wreckModel(true,4,true).userData.frigateLevel,undefined)
  assert.equal(wreckModel(false,99,true).name,'war-raft-wreck')
})

test('warship list starts on first render and freezes on a paused replay clock',()=>{
  const scene=new T.Scene(),applied=[]
  const layer=wrecks(scene,32,{apply:node=>applied.push(node)})
  for(const level of [0,1,7,10])layer.add({id:42+level,x:4,z:2,warRaft:true,level})
  assert.deepEqual(applied,scene.children)
  const pose=()=>scene.children.map(n=>{
    const tilt=n.children[0]
    return [tilt.position.y,tilt.rotation.x,tilt.rotation.z]
  })
  layer.update(120000)
  const start=pose()
  layer.update(120620)
  const first=pose()
  assert.notDeepEqual(first,start)
  layer.update(120620)
  assert.deepEqual(pose(),first)
  layer.update(126000)
  const rest=pose()
  assert.ok(rest[0][0]>rest[3][0]+.08)
  assert.ok(rest[1][2]<0&&rest[0][2]>0)
  layer.reset()
  assert.equal(scene.children.length,0)
})

test('all six transport wrecks match their refit and share only same-tier geometry',()=>{
  const models=Array.from({length:6},(_,level)=>wreckModel(true,level))
  const hashes=new Set(models.map(n=>digest(n).hash))
  assert.equal(hashes.size,6)
  for(const [level,node] of models.entries()){
    assert.equal(node.name,'transport-wreck-'+level)
    assert.equal(node.userData.ferryLevel,level)
    assert.equal(node.userData.frigateLevel,undefined)
    assert.ok(!hashes.has(digest(wreckModel(false,level,true)).hash))
    if(!level)continue
    const copy=wreckModel(true,level),tilt=node.children[0]
    assert.equal(digest(node).meshes,1)
    assert.notEqual(copy.children[0],tilt)
    const mesh=tilt.children[0]
    assert.equal(copy.children[0].children[0].geometry,mesh.geometry)
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
    const bounds=new T.Box3().setFromObject(node)
    assert.ok(bounds.min.z< -1.8&&bounds.max.z>1.8)
    assert.ok(bounds.min.y< -.32&&bounds.max.y>.45)
  }
  for(const bad of [NaN,-1,1.3,6])assert.equal(wreckModel(true,bad).userData.ferryLevel,0)
})

test('loaded ferry loss keeps the hull level, heading and draft without passenger models',()=>{
  const scene=new T.Scene(),layer=wrecks(scene)
  for(const level of [1,2,3,4,5])layer.add({id:41+level,x:level,z:0,facing:.7,transport:true,level})
  layer.update(12000)
  const height=()=>scene.children.map(n=>n.children[0].position.y)
  const initial=height()
  layer.update(16500)
  const settled=height()
  for(const [i,n] of scene.children.entries()){
    assert.equal(n.userData.ferryLevel,i+1)
    assert.equal(n.rotation.y,.7)
    assert.ok(settled[i]<initial[i])
    assert.equal(n.children[0].children.length,1)
  }
  assert.ok(settled[1]>settled[2]&&settled[2]>settled[3])
  layer.update(16500)
  assert.deepEqual(height(),settled)
})
