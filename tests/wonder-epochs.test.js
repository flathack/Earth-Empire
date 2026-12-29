import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {wonderModel,wonderProgress} from '../web/wonder-models.js'

const kinds=['babel','ishtar','zeus','alexandria','pharos','colosseum']

function digest(model){
  model.updateMatrixWorld(true)
  let hash=2166136261,meshes=0,vertices=0,triangles=0,maxR=0
  const names=[]
  const point=new T.Vector3()
  model.traverse(node=>{
    if(!node.isMesh)return
    meshes++
    names.push(node.name)
    const g=node.geometry,p=g.attributes.position
    vertices+=p.count
    triangles+=g.index.count/3
    for(let i=0;i<p.count;i+=Math.max(1,Math.floor(p.count/29))){
      point.fromBufferAttribute(p,i).applyMatrix4(node.matrixWorld)
      maxR=Math.max(maxR,Math.hypot(point.x,point.z))
      hash=Math.imul(hash^Math.round((point.x+point.y*3+point.z*5+20)*1e4),16777619)>>>0
    }
    const c=g.attributes.color
    for(let i=0;i<c.count;i+=Math.max(1,Math.floor(c.count/23)))
      hash=Math.imul(hash^Math.round((c.getX(i)+c.getY(i)*3+c.getZ(i)*5)*1e4),16777619)>>>0
  })
  const box=new T.Box3().setFromObject(model)
  return {hash:hash.toString(16),meshes,vertices,triangles,names:names.join(','),
    maxR:+maxR.toFixed(2),minY:+box.min.y.toFixed(2),maxY:+box.max.y.toFixed(2)}
}

for(const kind of kinds){
  test(kind+' has four distinct epoch styles inside the free-placement radius',()=>{
    const models=[3,6,9,12].map(epoch=>wonderModel(kind,0x4398cc,epoch))
    const signatures=models.map(digest)
    assert.equal(new Set(signatures.map(row=>row.hash)).size,4,kind)
    assert.equal(new Set(signatures.map(row=>row.names)).size,1,kind+' batches')
    assert.ok(signatures.every(row=>row.triangles<12000),kind)
    assert.ok(signatures.every(row=>row.minY>=-.2&&row.minY<=0&&row.maxY>2.8&&row.maxR<=4),kind)
    assert.ok(new Set(signatures.map(row=>row.maxY)).size>=3,kind+' silhouettes')
    for(const model of models){
      assert.ok(model.isGroup&&model.children.length<=3)
      model.traverse(node=>{
        if(!node.isMesh)return
        assert.equal(node.castShadow,true)
        assert.equal(node.receiveShadow,true)
        assert.ok(node.material.isMeshStandardMaterial&&node.material.map&&node.material.normalMap)
        const {position,normal,color,uv}=node.geometry.attributes
        for(const attr of [position,normal,color,uv]){
          assert.equal(attr.count,position.count)
          assert.ok(attr.array.every(Number.isFinite))
        }
        assert.ok(node.geometry.index.array.every(i=>i<position.count))
      })
      const count=()=>model.children.reduce((n,m)=>n+Math.min(m.geometry.index.count,m.geometry.drawRange.count),0)
      const full=count()
      wonderProgress(model,0)
      assert.equal(count(),0)
      wonderProgress(model,1)
      assert.equal(count(),full)
      wonderProgress(model,.5)
      const half=count()
      assert.ok(half>0&&half<full,kind+' half')
      wonderProgress(model,.25)
      const quarter=count()
      assert.ok(quarter>0&&quarter<half,kind+' quarter')
      wonderProgress(model,.5)
      assert.equal(count(),half)
      wonderProgress(model,1)
      assert.equal(count(),full)
      wonderProgress(model,0)
      assert.equal(count(),0)
    }
    assert.deepEqual(digest(wonderModel(kind,0x4398cc,4)),digest(wonderModel(kind,0x4398cc,5)))
    assert.deepEqual(digest(wonderModel(kind,0x4398cc,15)),digest(wonderModel(kind,0x4398cc,12)))
  })
}

test('wonder epoch styles keep team banners and masonry sharing isolated',()=>{
  for(const kind of kinds)for(const epoch of [3,6,9,12]){
    const blue=wonderModel(kind,0x4377bb,epoch),red=wonderModel(kind,0xb53733,epoch),copy=wonderModel(kind,0x4377bb,epoch)
    const cloth=kind+'-reed'
    assert.equal(blue.getObjectByName(cloth).material.color.getHex(),0x4377bb)
    assert.equal(red.getObjectByName(cloth).material.color.getHex(),0xb53733)
    for(const mesh of blue.children){
      const other=red.getObjectByName(mesh.name),again=copy.getObjectByName(mesh.name)
      assert.equal(mesh.geometry,other.geometry)
      assert.equal(mesh.geometry,again.geometry)
      mesh.visible=false
      assert.ok(other.visible&&again.visible)
      if(mesh.name!==cloth)assert.equal(mesh.material,other.material)
    }
    blue.children[0].position.y=-1
    assert.equal(copy.children[0].position.y,0)
  }
  const early=wonderModel('pharos',0x4377bb,3),modern=wonderModel('pharos',0x4377bb,12)
  assert.notEqual(early.getObjectByName('pharos-clay').geometry,modern.getObjectByName('pharos-clay').geometry)
  assert.throws(()=>wonderModel('unknown',0,3),RangeError)
})
