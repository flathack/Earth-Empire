import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from 'three'
import {wonderModel,wonderProgress} from '../web/wonder-models.js'

const kinds=['babel','ishtar','zeus','alexandria','pharos','colosseum']

test('all six monuments fit the free-placement radius, with bounded geometry and draw calls',()=>{
  const heights=new Set()
  for(const kind of kinds){
    const model=wonderModel(kind,0x4377bb)
    const bounds=new Box3().setFromObject(model,true)
    assert.ok(bounds.min.y<0&&bounds.min.y>-.2&&bounds.max.y>2.8,kind)
    heights.add(bounds.max.y)
    assert.ok(model.isGroup&&model.children.length<=3)
    let triangles=0
    const point=new Vector3()
    for(const mesh of model.children){
      assert.ok(mesh.castShadow&&mesh.receiveShadow)
      assert.ok(mesh.material.isMeshStandardMaterial&&mesh.material.map&&mesh.material.normalMap)
      const {position,normal,color,uv}=mesh.geometry.attributes
      for(const attr of [position,normal,color,uv]){
        assert.equal(attr.count,position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      for(let i=0;i<position.count;i++){
        point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
        assert.ok(Math.hypot(point.x,point.z)<4,kind)
      }
      assert.ok(mesh.geometry.index.array.every(i=>i<position.count))
      triangles+=mesh.geometry.index.count/3
    }
    assert.ok(triangles<12000,kind)
  }
  assert.equal(heights.size,kinds.length)
  assert.throws(()=>wonderModel('unknown',0),RangeError)
})

test('construction visibility and team banners are isolated with shared masonry',()=>{
  for(const kind of kinds){
    const first=wonderModel(kind,0x4377bb),second=wonderModel(kind,0xb53733)
    const cloth=kind+'-reed'
    assert.equal(first.getObjectByName(cloth).material.color.getHex(),0x4377bb)
    assert.equal(second.getObjectByName(cloth).material.color.getHex(),0xb53733)
    for(const mesh of first.children){
      const other=second.getObjectByName(mesh.name)
      mesh.visible=false
      assert.ok(other.visible)
      assert.equal(mesh.geometry,other.geometry)
      if(mesh.name!==cloth)assert.equal(mesh.material,other.material)
    }
  }
})

test('simultaneous foundations raise complete masonry courses independently and rewind',()=>{
  for(const kind of kinds){
    const a=wonderModel(kind,1),b=wonderModel(kind,2)
    const indices=model=>model.children.reduce((sum,m)=>sum+Math.min(m.geometry.index.count,m.geometry.drawRange.count),0)
    const full=indices(a)
    for(const t of [0,.5,1,.25,0,1]){
      wonderProgress(a,t)
      assert.equal(indices(b),full)
      if(t===0||t===1)assert.equal(indices(a),full*t)
      else assert.ok(indices(a)>0&&indices(a)<full)
    }
  }
})
