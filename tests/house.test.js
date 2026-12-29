import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3} from 'three'
import {houseModel} from '../web/house.js'

test('three house variants stay grounded inside the 1.65 metre footprint',()=>{
  const roofs=new Set()
  for(let id=0;id<3;id++){
    const root=houseModel(0x4398cc,id)
    assert.ok(root.isGroup)
    assert.equal(root.children.length,3)
    const box=new Box3().setFromObject(root)
    assert.ok(box.min.y<=0 && box.min.y>-.11)
    assert.ok(box.max.y>2.9 && box.max.y<3.25)
    roofs.add(root.getObjectByName('reed').geometry)
    for(const mesh of root.children){
      assert.ok(mesh.castShadow&&mesh.receiveShadow)
      assert.ok(mesh.material.isMeshStandardMaterial)
      assert.ok(mesh.material.normalMap?.image.data.some(x=>x<110))
      assert.ok(mesh.material.map?.image.data.some(x=>x<170))
      const {position,uv,normal}=mesh.geometry.attributes
      assert.ok(uv.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
      for(let i=0;i<position.count;i++)
        assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=1.65)
    }
  }
  assert.equal(roofs.size,3)
})

test('construction and team dye do not affect other copies of a house',()=>{
  const a=houseModel(0x4398cc,1),b=houseModel(0x4398cc,4),c=houseModel(0xc54d32,1)
  a.scale.y=.35
  assert.equal(b.scale.y,1)
  assert.equal(a.getObjectByName('reed').geometry,c.getObjectByName('reed').geometry)
  const timber=node=>node.getObjectByName('wood').geometry.attributes
  assert.equal(timber(a).position,timber(c).position)
  assert.equal(timber(a).color,timber(b).color)
  assert.notDeepEqual(timber(a).color.array,timber(c).color.array)
})
