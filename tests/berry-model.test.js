import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {berryModel,berryDetail} from '../web/berry-model.js'

test('berry LOD is local to each clone and leaves the selection ring intact',()=>{
  const shrub=berryModel(11),root=new T.Group()
  const ring=new T.Mesh(new T.RingGeometry(),new T.MeshBasicMaterial())
  root.add(shrub,ring)
  const other=root.clone(),mesh=shrub.children[0],far=mesh.geometry,mark=ring.geometry
  assert.equal(berryModel(15).children[0].geometry,far)
  assert.notEqual(berryModel(12).children[0].geometry,far)
  berryDetail(root,21,false)
  assert.equal(mesh.geometry,far)
  berryDetail(root,10,false)
  const near=mesh.geometry
  assert.notEqual(near,far)
  assert.equal(other.children[0].children[0].geometry,far)
  assert.equal(root.children.at(-1).geometry,mark)
  berryDetail(root,21,false)
  assert.equal(mesh.geometry,near)
  berryDetail(root,24,false)
  assert.equal(mesh.geometry,far)
  berryDetail(root,10,false)
  assert.equal(mesh.geometry,near)
  berryDetail(root,10,true)
  assert.equal(mesh.geometry,far)
})

test('berry silhouettes match at both distances, with shadows and bounded triangles',()=>{
  for(let id=0;id<4;id++){
    const shrub=berryModel(id),[mesh]=shrub.children
    assert.equal(shrub.children.length,1)
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    const far=mesh.geometry
    berryDetail(shrub,7,false)
    const near=mesh.geometry
    assert.ok(far.index.count/3<2700&&near.index.count/3<15000)
    for(const g of [near,far]){
      g.computeBoundingBox()
      assert.ok(g.boundingBox.min.y<0&&g.boundingBox.max.y>1.2)
      const {normal,position,color}=g.attributes
      assert.equal(normal.count,position.count)
      assert.equal(color.count,position.count)
      assert.ok(normal.array.every(Number.isFinite))
      assert.ok(g.index.array.every(i=>i<position.count))
    }
    for(const side of ['min','max'])assert.ok(near.boundingBox[side].distanceTo(far.boundingBox[side])<.04)
  }
})
