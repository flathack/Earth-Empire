import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {treeWood,treeDetail} from '../web/tree-model.js'

const tips=Array.from({length:24},(_,i)=>new T.Vector3(Math.cos(i),3+i/16,Math.sin(i)))

test('tree clones can change detail independently without replacing cutaway materials',()=>{
  const tree=new T.Group(),wood=treeWood(3,tips)
  tree.add(wood)
  const copy=tree.clone(),far=wood.geometry
  wood.material=wood.material.clone()
  const cut=wood.material
  treeDetail(tree,20,false)
  const near=wood.geometry
  assert.notEqual(far,near)
  assert.equal(copy.children[0].geometry,far)
  treeDetail(tree,22,false)
  assert.equal(wood.geometry,near)
  treeDetail(tree,24,false)
  assert.equal(wood.geometry,far)
  treeDetail(tree,15,true)
  assert.equal(wood.geometry,far)
  assert.equal(wood.material,cut)
})

test('bark follows finite rings with a flared base and shared surface maps',()=>{
  const wood=treeWood(0,tips)
  for(let id=0;id<7;id++){
    const mesh=treeWood(id,tips)
    assert.equal(mesh.material,wood.material)
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    for(const distance of [38,8]){
      treeDetail(mesh,distance,false)
      const g=mesh.geometry,{position,normal,uv}=g.attributes
      assert.ok(g.index.count/3<(distance===38?300:1500))
      assert.ok(g.index.array.every(i=>i<position.count))
      for(const a of [position,normal,uv])assert.ok(a.array.every(Number.isFinite))
      const radii=[]
      for(let i=0;i<position.count;i++)if(position.getY(i)<.2)
        radii.push(Math.hypot(position.getX(i),position.getZ(i)))
      assert.ok(Math.max(...radii)>(distance===38?.35:.7))
    }
  }
})
