import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {treeCrown} from '../web/crown.js'
import {treeWood,treeDetail} from '../web/tree-model.js'

test('crown LOD retains its cutaway material and only changes the local clone',()=>{
  const {canopy,tips}=treeCrown(1)
  const tree=new T.Group()
  tree.add(canopy,treeWood(1,tips))
  const other=tree.clone()
  const far=canopy.geometry
  const paint=canopy.material.clone()
  canopy.material=paint
  treeDetail(tree,57,false)
  const near=canopy.geometry
  assert.notEqual(far,near)
  assert.equal(other.children[0].geometry,far)
  treeDetail(tree,60,false)
  assert.equal(canopy.geometry,near)
  treeDetail(tree,64,false)
  assert.equal(canopy.geometry,far)
  treeDetail(tree,35,true)
  assert.equal(canopy.geometry,far)
  treeDetail(tree,27,true)
  assert.equal(canopy.geometry,near)
  assert.equal(canopy.material,paint)
})

test('all seven crowns curve around their branch tips and share the Rust leaf texture',()=>{
  const shared=treeCrown(0).canopy.material.map
  assert.equal(shared.image.data.length,256*256*4)
  const forms=new Set()
  for(let id=0;id<7;id++){
    const {canopy,tips}=treeCrown(id)
    assert.equal(tips.length,24)
    forms.add(JSON.stringify(tips))
    assert.ok(canopy.receiveShadow&&canopy.castShadow)
    assert.equal(canopy.material.map,shared)
    assert.equal(canopy.material.side,T.DoubleSide)
    for(const distance of [120,15]){
      treeDetail(canopy,distance,false)
      const geo=canopy.geometry
      const {normal,position}=geo.attributes
      assert.equal(geo.index.count/3,distance===120?192:768)
      assert.ok(geo.index.array.every(i=>i<position.count))
      for(let i=0;i<position.count;i+=9){
        const p=j=>new T.Vector3().fromBufferAttribute(position,i+j)
        const plane=new T.Plane().setFromCoplanarPoints(p(1),p(3),p(5))
        assert.ok(Math.abs(plane.distanceToPoint(p(0)))>.2)
        assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5)
      }
    }
  }
  assert.equal(forms.size,7)
})
