import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3} from 'three'
import {navalYardModel} from '../web/naval-yard.js'
import {dockPose} from '../web/fishing.js'
import {hasDamageSmoke} from '../web/damage-fx.js'
import {ruinModel} from '../web/ruins.js'
import {epochModelTypes} from '../web/epoch-style.js'

test('naval yard batches, normals and finite industrial and modern meshes',()=>{
  const counts=new Set()
  for(const epoch of [10,11,12,13,14,15]){
    const node=navalYardModel(0x4398cc,epoch)
    let batches=0,triangles=0
    const textures=new Set()
    node.traverse(mesh=>{
      if(!mesh.isMesh)return
      batches++
      assert.ok(mesh.castShadow&&mesh.receiveShadow&&mesh.material.isMeshStandardMaterial)
      if(mesh.material.map&&mesh.material.normalMap)textures.add(mesh.material.normalMap)
      const {position,normal,color,uv}=mesh.geometry.attributes
      triangles+=position.count/3
      for(const field of [position,normal,color,uv]){
        assert.equal(field.count,position.count)
        assert.ok(field.array.every(Number.isFinite))
      }
    })
    counts.add(triangles)
    assert.ok(triangles<5000&&batches<=10)
    assert.ok(textures.size>=3)
    const bounds=new Box3().setFromObject(node,true)
    assert.ok(bounds.min.x>=-1.44&&bounds.max.x<=1.44&&bounds.max.z<=1.8)
    assert.ok(bounds.max.y>3&&bounds.max.y<3.6)
  }
  assert.equal(counts.size,2)
  assert.ok(epochModelTypes.has('navalYard')&&hasDamageSmoke('navalYard'))
  assert.ok(ruinModel('navalYard').children.length)
})

test('construction and team markings are independent and the slip reaches either river bank',()=>{
  const first=navalYardModel(0x4398cc,10),second=navalYardModel(0xc54d32,11)
  const livery=node=>node.getObjectByName('yard-livery')
  assert.equal(livery(first).geometry,livery(second).geometry)
  assert.equal(livery(first).material.color.getHex(),0x4398cc)
  assert.equal(livery(second).material.color.getHex(),0xc54d32)
  dockPose(first,4,0)
  assert.ok(!first.children[0].visible&&!first.children[1].visible)
  assert.ok(second.children[0].visible&&second.children[1].visible)
  dockPose(first,4,.2)
  assert.ok(first.children[0].visible&&!first.children[1].visible)
  for(const z of [-5.5,-4.153,3.8,5.27]){
    first.position.z=z
    dockPose(first,z)
    assert.ok(first.children[1].visible)
    first.updateMatrixWorld(true)
    const bounds=new Box3().setFromObject(first.getObjectByName('yard-slipway'),true)
    const edge=z<0?-bounds.max.z:bounds.min.z
    assert.ok(Math.abs(edge-2.1)<.1)
  }
})
