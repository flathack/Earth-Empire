import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {lunarSupply,supplyModel} from '../web/lunar-supplies.js'

test('only lunar vegetation uses cargo models',()=>{
  const moon={kind:'Moon'}
  assert.equal(lunarSupply(moon,'Tree'),'lumber')
  assert.equal(lunarSupply(moon,'Berries'),'rations')
  for(const kind of ['Iron','Mineral','Stone','Gold','Villager'])assert.equal(lunarSupply(moon,kind),null)
  for(const kind of ['Tree','Berries'])assert.equal(lunarSupply({kind:'Planet'},kind),null)
})

test('all pallet variants fit the original collection disc and share meshes',()=>{
  for(const kind of ['lumber','rations'])for(let i=0;i<3;i++){
    const model=supplyModel(kind,i),copy=supplyModel(kind,i+3)
    model.updateMatrixWorld()
    assert.notEqual(copy,model)
    assert.equal(copy.children[0].geometry,model.children[0].geometry)
    let top=0,radius=0
    const v=new Vector3()
    for(const mesh of model.children){
      assert.ok(mesh.castShadow&&mesh.receiveShadow)
      const attr=mesh.geometry.attributes.position
      for(let j=0;j<attr.count;j++){
        v.fromBufferAttribute(attr,j).applyMatrix4(mesh.matrixWorld)
        top=Math.max(top,v.y)
        radius=Math.max(radius,Math.hypot(v.x,v.z))
      }
    }
    assert.ok(radius>.9&&radius<=1)
    assert.ok(top>1&&top<1.4)
  }
})
