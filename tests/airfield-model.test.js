import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Mesh} from 'three'
import {airfieldModel,airfieldProgress,markAirfield} from '../web/airfield.js'

test('both airfields fit the unrounded placement radius with bounded batches and textured surfaces',()=>{
  const counts=new Set()
  for(let epoch=10;epoch<=15;epoch++){
    const field=airfieldModel(0x4398cc,epoch)
    let batches=0,triangles=0
    const relief=new Set()
    field.traverse(mesh=>{
      if(!mesh.isMesh)return
      batches++
      assert.ok(mesh.castShadow&&mesh.receiveShadow&&mesh.material.isMeshStandardMaterial)
      const {position,normal,color,uv}=mesh.geometry.attributes
      triangles+=position.count/3
      for(const field of [position,normal,color,uv]){
        assert.equal(field.count,position.count)
        assert.ok(field.array.every(Number.isFinite))
      }
      for(let i=0;i<position.count;i++)
        assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=3.2)
      if(mesh.material.map&&mesh.material.normalMap)relief.add(mesh.material.normalMap)
    })
    counts.add(triangles)
    assert.ok(triangles<6000&&batches<=8)
    assert.ok(relief.size>=2)
    const bounds=new Box3().setFromObject(field,true)
    assert.ok(bounds.max.y>3&&bounds.max.y<4)
    assert.equal(bounds.max.y>3.5,epoch>=12)
  }
  assert.equal(counts.size,2)
})

test('apron, buildings and signals are reversible without recolouring another airfield',()=>{
  const one=airfieldModel(0x4398cc,10),two=airfieldModel(0xd1563b,11)
  const livery=n=>n.getObjectByName('airfield-livery')
  assert.equal(livery(one).geometry,livery(two).geometry)
  assert.equal(livery(one).material.color.getHex(),0x4398cc)
  assert.equal(livery(two).material.color.getHex(),0xd1563b)
  for(const [progress,n] of [[0,0],[.1,1],[.5,2],[1,3],[.3,2],[0,0],[1,3]]){
    airfieldProgress(one,progress)
    const active=one.children.filter(c=>c.visible)
    assert.equal(active.length,n)
    for(const c of active)assert.ok(c.scale.y>0&&c.scale.y<=1)
    assert.ok(two.children.every(c=>c.visible&&c.scale.y===1))
  }
})

test('selection follows both runway ends and leaves the apron unfilled',()=>{
  const marker=new Mesh()
  marker.rotation.x=-Math.PI/2
  markAirfield(marker)
  const box=new Box3().setFromObject(marker,true)
  assert.ok(box.min.x< -10&&box.max.x>10)
  assert.ok(box.min.z< -3.2&&box.max.z>3.2)
  assert.equal(marker.geometry.parameters.shapes.holes.length,1)
})
