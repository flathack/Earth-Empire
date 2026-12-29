import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {finishLodge} from '../web/lodge.js'
import {lodgeModel} from '../web/lodges.js'

const glb=await readFile(new URL('../web/lodge.glb',import.meta.url))
const {scene:house}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'')
finishLodge(house)
const kinds=['town','barracks','archery']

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
  const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3())
  return {hash:hash.toString(16),meshes,vertices,tints:tints.join(','),
    minY:+box.min.y.toFixed(2),maxY:+box.max.y.toFixed(2),size:size.toArray().map(value=>+value.toFixed(2))}
}

for(const kind of kinds){
  test(kind+' has four distinct epoch styles with grounded finite geometry',()=>{
    const models=[3,6,9,12].map(epoch=>lodgeModel(kind,house,0x4398cc,epoch))
    const signatures=models.map(digest)
    assert.equal(new Set(signatures.map(row=>row.hash)).size,4,kind)
    assert.ok(signatures.every(row=>row.meshes===3&&row.vertices>10000),kind)
    assert.equal(new Set(signatures.map(row=>row.tints)).size,4,kind)
    assert.ok(new Set(signatures.map(row=>row.maxY)).size>=3,kind+' silhouettes')
    const flags=signatures[0]
    assert.equal(flags.minY>=-.35&&flags.minY<=-.1,true,kind)
    assert.ok(signatures.slice(1).every(row=>row.maxY>flags.maxY),kind+' taller epochs')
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
    assert.deepEqual(digest(lodgeModel(kind,house,0x4398cc,4)),digest(lodgeModel(kind,house,0x4398cc,5)))
    assert.deepEqual(digest(lodgeModel(kind,house,0x4398cc,15)),digest(lodgeModel(kind,house,0x4398cc,12)))
  })
}

test('lodge epoch styles keep team colour, base materials and copies isolated',()=>{
  const timber=house.getObjectByName('Timber').material
  const reed=house.getObjectByName('Reed').material
  assert.equal(timber.color.getHex(),0xffffff)
  assert.equal(reed.color.getHex(),0xffffff)
  for(const kind of kinds)for(const epoch of [3,6,9,12]){
    const blue=lodgeModel(kind,house,0x4398cc,epoch),red=lodgeModel(kind,house,0xc54d32,epoch)
    assert.notEqual(blue,red)
    assert.equal(blue.children[0].scale.x,red.children[0].scale.x)
    const blueHash=digest(blue).hash,redHash=digest(red).hash
    assert.notEqual(blueHash,redHash,kind+' '+epoch+' team colour')
    blue.scale.y=.3
    assert.equal(red.scale.y,1)
    assert.equal(house.getObjectByName('Timber').material.color.getHex(),0xffffff)
    assert.equal(house.getObjectByName('Reed').material.color.getHex(),0xffffff)
  }
  assert.equal(lodgeModel('town',house,0x4398cc,3).children[0].getObjectByName('Timber').material,timber)
  assert.throws(()=>lodgeModel('farm',house,0x4398cc,3),/Unsupported lodge model/)
})
