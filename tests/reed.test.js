import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {finishLodge,roofDetail} from '../web/lodge.js'

test('reed cuts match across both faces and the surface relief follows the stems',async()=>{
  const glb=await readFile(new URL('../web/lodge.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'')
  const reed=scene.getObjectByName('Reed')
  const original=reed.geometry.attributes.position
  finishLodge(scene)
  const far=reed.geometry
  roofDetail(scene,15)
  const {position,uv,color,normal}=reed.geometry.attributes
  assert.equal(position.count,original.count*4)
  assert.ok(reed.geometry.index.count/3<20000)
  for(const a of [position,uv,color,normal]){
    assert.equal(a.count,position.count)
    assert.ok(a.array.every(Number.isFinite))
  }
  for(let i=0;i<position.count;i+=32){
    const cuts=new Set()
    for(let j=i;j<i+16;j+=2){
      for(const axis of ['getX','getY','getZ'])assert.equal(position[axis](j),position[axis](j+16))
      cuts.add(position.getY(j))
      assert.ok(position.getY(j+1)>position.getY(j))
      assert.ok(position.getY(j+17)<position.getY(j))
    }
    assert.ok(cuts.size>5)
  }
  const {data,width}=reed.material.normalMap.image
  let across=0,along=0
  for(let i=0;i<data.length;i+=4){
    across+=Math.abs(data[i]-128)
    along+=Math.abs(data[i+1]-128)
  }
  assert.ok(width>=512&&along>0&&across>along*3)
  const clone=scene.clone()
  const other=clone.getObjectByName('Reed')
  assert.equal(other.geometry,reed.geometry)
  roofDetail(clone,24)
  assert.equal(other.geometry,reed.geometry)
  roofDetail(clone,26)
  assert.equal(other.geometry,far)
  assert.notEqual(other.geometry,reed.geometry)
  roofDetail(clone,23)
  assert.equal(other.geometry,far)
  roofDetail(clone,20)
  assert.equal(other.geometry,reed.geometry)
  roofDetail(clone,10,true)
  assert.equal(other.geometry,far)
})
