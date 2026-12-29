import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {finishLodge} from '../web/lodge.js'
import {civicModel} from '../web/civic-models.js'

const glb=await readFile(new URL('../web/lodge.glb',import.meta.url))
const {scene:house}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'')
finishLodge(house)
const stages=['settlement','capital']

function digest(model){
  model.updateMatrixWorld(true)
  let hash=2166136261,meshes=0,vertices=0
  const positions=[],colors=[],tints=[]
  const point=new T.Vector3()
  model.traverse(node=>{
    if(!node.isMesh)return
    meshes++
    const p=node.geometry.attributes.position
    vertices+=p.count
    for(let i=0;i<p.count;i+=Math.max(1,Math.floor(p.count/23))){
      point.fromBufferAttribute(p,i).applyMatrix4(node.matrixWorld)
      for(const value of point.toArray())positions.push(+value.toFixed(3))
    }
    const c=node.geometry.attributes.color
    if(c)for(let i=0;i<c.count;i+=Math.max(1,Math.floor(c.count/17)))colors.push(+c.getX(i).toFixed(3))
    tints.push(node.material.color.getHexString())
  })
  for(const value of positions)hash=Math.imul(hash^Math.round((value+20)*1e4),16777619)>>>0
  for(const value of colors)hash=Math.imul(hash^Math.round(value*1e4),16777619)>>>0
  const box=new T.Box3().setFromObject(model)
  return {hash:hash.toString(16),meshes,vertices,tints:tints.join(','),
    minY:+box.min.y.toFixed(2),maxY:+box.max.y.toFixed(2),
    minX:+box.min.x.toFixed(2),maxX:+box.max.x.toFixed(2),minZ:+box.min.z.toFixed(2),maxZ:+box.max.z.toFixed(2)}
}

for(const stage of stages){
  test(stage+' has four distinct epoch styles with grounded finite geometry',()=>{
    const models=[3,6,9,12].map(epoch=>civicModel(stage,house,0x4398cc,epoch))
    const signatures=models.map(digest)
    assert.equal(new Set(signatures.map(row=>row.hash)).size,4,stage)
    assert.ok(signatures.every(row=>row.meshes===3&&row.vertices>25000))
    assert.equal(new Set(signatures.map(row=>row.tints)).size,4,stage)
    assert.ok(new Set(signatures.map(row=>row.maxY)).size>=3,stage+' silhouettes')
    const early=signatures[0]
    assert.ok(early.minY>=-.2&&early.minY<=0&&early.maxY>2.5,stage)
    assert.ok(signatures.slice(1).every(row=>row.maxY>early.maxY),stage+' taller epochs')
    for(const model of models){
      assert.equal(model.children.length,2)
      model.traverse(node=>{
        if(!node.isMesh)return
        assert.equal(node.castShadow,true)
        assert.equal(node.receiveShadow,true)
        assert.ok(node.material.isMeshStandardMaterial)
        const {position,normal}=node.geometry.attributes
        assert.ok(normal.array.every(Number.isFinite))
        for(let i=0;i<position.count;i+=Math.max(1,Math.floor(position.count/31))){
          assert.ok(Number.isFinite(position.getX(i))&&Number.isFinite(position.getY(i))&&Number.isFinite(position.getZ(i)))
        }
      })
    }
    assert.deepEqual(digest(civicModel(stage,house,0x4398cc,4)),digest(civicModel(stage,house,0x4398cc,5)))
    assert.deepEqual(digest(civicModel(stage,house,0x4398cc,15)),digest(civicModel(stage,house,0x4398cc,12)))
  })
}

test('civic epoch styles keep team colour, base materials and copies isolated',()=>{
  const timber=house.getObjectByName('Timber').material
  assert.equal(timber.color.getHex(),0xffffff)
  for(const stage of stages)for(const epoch of [3,6,9,12]){
    const blue=civicModel(stage,house,0x4398cc,epoch),red=civicModel(stage,house,0xc54d32,epoch),copy=civicModel(stage,house,0x4398cc,epoch)
    assert.notEqual(blue,copy)
    assert.equal(blue.children[1].geometry,copy.children[1].geometry)
    assert.notDeepEqual(blue.children[1].geometry.attributes.color.array,red.children[1].geometry.attributes.color.array)
    blue.children[0].position.y=-1
    blue.getObjectByName('Reed').visible=false
    assert.equal(copy.children[0].position.y,0)
    assert.equal(copy.getObjectByName('Reed').visible,true)
    assert.equal(house.getObjectByName('Timber').material.color.getHex(),0xffffff)
  }
  assert.equal(civicModel('settlement',house,0x4398cc,3).children[0].getObjectByName('Timber').material,timber)
  assert.throws(()=>civicModel('unknown',house,0,3),RangeError)
})
