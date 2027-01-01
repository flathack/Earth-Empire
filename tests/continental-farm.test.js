import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {continentalFarm,fieldDetail} from '../web/continental-farm.js'

for(const [epoch,top] of [[3,1.347],[6,1.735],[9,2.973],[12,1.748]])for(const far of [false,true]){
  test('continental field keeps both paths, centre and tools accessible in epoch '+epoch+' far='+far,()=>{
    const field=continentalFarm(epoch)
    fieldDetail(field,far?38:15)
    field.updateMatrixWorld(true)
    assert.equal(field.children.length,3)
    const beds=[0,0,0,0]
    let radius=0,triangles=0
    for(const mesh of field.children){
      assert.ok(mesh.castShadow&&mesh.receiveShadow&&mesh.material.isMeshStandardMaterial)
      const g=mesh.geometry,{position,normal,uv,color}=g.attributes
      triangles+=(g.index?.count??position.count)/3
      if(mesh.name!=='field-tools'){
        assert.ok(mesh.material.map&&mesh.material.normalMap)
        assert.ok(uv.array.every(Number.isFinite))
      }
      assert.ok(normal.array.every(Number.isFinite)&&color.array.every(Number.isFinite))
      for(let i=0;i<position.count;i++){
        const point=new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
        const {x,y,z}=point,r=Math.hypot(x,z)
        radius=Math.max(radius,r)
        assert.ok(r<=4&&y>=0&&y<3)
        if(mesh.name==='field-soil'){
          if(Math.min(Math.abs(x),Math.abs(z))<.6)assert.ok(y<.03)
        }else{
          assert.ok(Math.abs(x)>=.6&&Math.abs(z)>=.6&&r>=.8)
          if(mesh.name==='field-grain'&&y>.75)beds[Number(x>0)+2*Number(z>0)]++
        }
      }
    }
    assert.ok(radius>3.98&&triangles<(far?9200:34000))
    assert.ok(beds.every(n=>n>(far?500:1000)))
    assert.ok(Math.abs(new Box3().setFromObject(field,true).max.y-top)<.001)
    for(const angle of [0,Math.PI/2])for(let i=-38;i<=38;i++){
      const origin=new Vector3(i*.1*Math.cos(angle),3,i*.1*Math.sin(angle))
      const [hit]=new Raycaster(origin,new Vector3(0,-1,0)).intersectObject(field,true)
      assert.equal(hit.object.name,'field-soil')
      assert.ok(hit.point.y<.03)
    }
  })
}

test('continental fields share the same style buffers without sharing construction or visibility',()=>{
  const models=[3,6,9,12].map(epoch=>continentalFarm(epoch))
  assert.equal(new Set(models.map(f=>f.getObjectByName('field-grain').geometry)).size,4)
  for(const [i,field] of models.entries()){
    field.children[1].position.y=-1
    field.children[1].visible=false
    const copy=continentalFarm([5,8,11,15][i])
    assert.equal(field.children[1].geometry,copy.children[1].geometry)
    assert.equal(copy.children[1].position.y,0)
    assert.equal(copy.children[1].visible,true)
  }
})

test('field zoom retains the current tier in the transition band and changes only the requested instance',()=>{
  const a=continentalFarm(9),b=continentalFarm(9)
  const buffers=f=>f.children.map(m=>m.geometry)
  const near=buffers(b)
  fieldDetail(a,24)
  assert.deepEqual(buffers(a),near)
  fieldDetail(a,25)
  const far=buffers(a)
  assert.notEqual(far[0],near[0])
  assert.notEqual(far[1],near[1])
  assert.equal(far[2],near[2])
  assert.deepEqual(buffers(b),near)
  fieldDetail(a,22)
  assert.deepEqual(buffers(a),far)
  fieldDetail(a,21.99)
  assert.deepEqual(buffers(a),near)
  fieldDetail(b,10,true)
  assert.deepEqual(buffers(b),far)
})
