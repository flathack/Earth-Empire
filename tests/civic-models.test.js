import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Box3, Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {civicModel} from '../web/civic-models.js'

const glb=await readFile(new URL('../web/lodge.glb',import.meta.url))
const {scene:house}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'')
const stages=['settlement','capital']

test('both civic stages fit the build radius and have distinct heights',()=>{
  const heights=[]
  for(const stage of stages){
    const model=civicModel(stage,house,0x4398cc)
    assert.ok(model.isGroup)
    assert.equal(model.children.length,2)
    const box=new Box3().setFromObject(model,true)
    assert.ok(box.min.y<=0 && box.min.y>-.2)
    heights.push(box.max.y)
    const point=new Vector3()
    model.traverse(node=>{
      if(!node.isMesh)return
      const position=node.geometry.attributes.position
      for(let i=0;i<position.count;i++){
        point.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld)
        assert.ok(Math.hypot(point.x,point.z)<3,stage)
      }
    })
  }
  assert.ok(heights[0]>2.5 && heights[1]-heights[0]>1.5)
})

test('construction and team colours are isolated across copies',()=>{
  for(const stage of stages){
    const original=civicModel(stage,house,0x4398cc)
    const copy=civicModel(stage,house,0x4398cc)
    const other=civicModel(stage,house,0xb14333)
    const [hall,details]=copy.children
    hall.position.y=-1
    hall.getObjectByName('Reed').visible=false
    details.visible=false
    assert.ok(house.getObjectByName('Reed').visible)
    assert.ok(original.children[0].getObjectByName('Reed').visible)
    assert.equal(original.children[0].position.y,0)
    assert.ok(original.children[1].visible)
    assert.ok(details.castShadow && details.receiveShadow)
    assert.equal(details.geometry,original.children[1].geometry)
    assert.notDeepEqual(details.geometry.attributes.color.array,other.children[1].geometry.attributes.color.array)
  }
  assert.throws(()=>civicModel('unknown',house,0),RangeError)
})
