import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3} from 'three'
import {siegeWorkshopModel} from '../web/siege-workshop.js'
import {epochModelTypes} from '../web/epoch-style.js'
import {hasDamageSmoke} from '../web/damage-fx.js'
import {ruinModel} from '../web/ruins.js'
import {cameraPitch} from '../web/camera.js'

test('siege workshop fits the free two-metre site in each era with three construction stages',()=>{
  const heights=new Set()
  for(const epoch of [4,6,9,13]){
    const model=siegeWorkshopModel(0x4398cc,epoch)
    assert.deepEqual([...new Set(model.children.map(mesh=>mesh.userData.phase))],[0,1,2])
    const bounds=new Box3().setFromObject(model,true)
    assert.ok(bounds.min.y<0&&bounds.min.y>-.2)
    assert.ok(bounds.max.y>3&&bounds.max.y<3.85)
    heights.add(bounds.max.y)
    assert.ok(model.children.length<=10)
    let triangles=0
    for(const mesh of model.children){
      assert.ok(mesh.castShadow&&mesh.receiveShadow)
      const {position,uv,color,normal}=mesh.geometry.attributes
      triangles+=position.count/3
      for(const attr of [position,uv,color,normal]){
        assert.equal(attr.count,position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      for(let i=0;i<position.count;i++)
        assert.ok(Math.hypot(position.getX(i),position.getZ(i))<2)
      if(mesh.name==='wood'||mesh.name==='clay')
        assert.ok(mesh.material.normalMap&&mesh.material.map)
    }
    assert.ok(triangles<6500)
  }
  assert.equal(heights.size,4)
  assert.ok(epochModelTypes.has('siege'))
})

test('placement and team colours are isolated while mesh buffers are shared',()=>{
  const a=siegeWorkshopModel(0x4398cc,4),b=siegeWorkshopModel(0xc54d32,5)
  a.children[0].visible=false
  assert.ok(b.children[0].visible)
  assert.equal(a.children[0].geometry,b.children[0].geometry)
  assert.equal(a.getObjectByName('cloth').material.color.getHex(),0x4398cc)
  assert.equal(b.getObjectByName('cloth').material.color.getHex(),0xc54d32)
  assert.ok(hasDamageSmoke('siege'))
  assert.ok(ruinModel('siege').children.length>0)
  const pitch=entities=>cameraPitch({x:0,z:0},11,0,1,entities)
  assert.ok(pitch([{type:'siege',x:0,z:4}])>pitch([]))
})
