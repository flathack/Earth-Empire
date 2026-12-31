import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {ruinModel,hasRuin,ruins} from '../web/ruins.js'
import {catalogue} from '../tools/catalogue.mjs'

const expected=[
  'wall','gate','tower','babel','ishtar','zeus','alexandria','pharos','colosseum',
  'dock','navalYard','airfield','house','settlement','capital','barracks','archery','stable','siege','town','farm','granary',
  'temple','hospital','university',
]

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

test('every katalogised building type resolves to a finite shadowed ruin model',()=>{
  const listed=new Set()
  for(const profile of ['EE','AoC'])for(const building of catalogue(profile).buildings)listed.add(building.id)
  assert.deepEqual([...listed].sort(),[...expected].sort())
  const signatures=new Set()
  for(const type of expected){
    assert.equal(hasRuin(type),true,type)
    const first=ruinModel(type),second=ruinModel(type)
    assert.ok(first&&second&&first!==second,type)
    const signature=digest(first)
    assert.ok(signature.meshes>=2&&signature.vertices>500,type)
    signatures.add(signature.hash)
    const box=new T.Box3().setFromObject(first),size=box.getSize(new T.Vector3())
    assert.ok(box.min.toArray().every(Number.isFinite)&&box.max.toArray().every(Number.isFinite),type)
    assert.ok(size.x>.5&&size.y>.2&&size.z>.5,type+' '+size.toArray())
    first.traverse(node=>{
      if(!node.isMesh)return
      assert.equal(node.castShadow,true,type)
      assert.equal(node.receiveShadow,true,type)
      for(const value of node.geometry.attributes.position.array)assert.ok(Number.isFinite(value),type)
    })
    assert.deepEqual(digest(second),signature)
  }
  assert.equal(signatures.size,expected.length)
  assert.equal(hasRuin('soldier'),false)
  assert.equal(ruinModel('soldier'),null)
})

test('ruins follow terrain, cap their scene entries and clear on reset',()=>{
  const scene=new T.Scene(),height=(x,z)=>Math.max(0,x*.1+z*.02)
  const layer=ruins(scene,height,3)
  for(let i=0;i<8;i++)layer.add({id:i+1,type:i%2?'house':'wall',x:i,z:-i*.5})
  assert.equal(layer.count(),3)
  assert.equal(scene.children.length,3)
  for(const node of scene.children){
    assert.ok(Number.isFinite(node.position.x)&&Number.isFinite(node.position.z))
    assert.ok(Math.abs(node.position.y-height(node.position.x,node.position.z))<1e-9)
  }
  layer.add({id:20,type:'soldier',x:0,z:0})
  layer.add({id:21,type:'house',x:NaN,z:0})
  layer.add({id:22,type:'house',x:0,z:Infinity})
  assert.equal(layer.count(),3)
  assert.equal(scene.children.length,3)
  layer.reset()
  assert.equal(layer.count(),0)
  assert.equal(scene.children.length,0)
})

test('fallen forts retain the last visible axis, including zero',()=>{
  const scene=new T.Scene(),layer=ruins(scene,()=>0)
  for(const type of ['wall','gate','tower'])for(const facing of [0,-.61,1.23]){
    layer.add({id:9,type,x:-7.325,z:2.9,facing})
    assert.equal(scene.children.at(-1).rotation.y,facing)
  }
})

test('continental arena rubble preserves its axes and is isolated from compact ruins',()=>{
  const compact=ruinModel('colosseum')
  const scene=new T.Scene(),debris=ruins(scene,()=>0)
  debris.add({id:42,type:'colosseum',x:0,z:0,arena:2})
  const [large]=scene.children
  assert.notEqual(digest(compact).hash,digest(large).hash)
  const size=new T.Box3().setFromObject(large,true).getSize(new T.Vector3())
  assert.ok(size.x>21&&size.x<=24&&size.z>16&&size.z<=19.44)
  assert.equal(large.rotation.y,0)
  assert.equal(digest(compact).hash,digest(ruinModel('colosseum')).hash)
})
