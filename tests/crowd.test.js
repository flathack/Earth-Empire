import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Group,Matrix4,Vector3,Raycaster} from 'three'
import {crowd} from '../web/crowd.js'
import {person,pose,detail} from '../web/people.js'
import {releaseRig} from '../web/rig.js'

test('instancing preserves distinct world poses, depth, picking, LOD and resource disposal',()=>{
  const scene=new Scene(),draw=crowd(scene)
  const roots=Array.from({length:5},(_,i)=>{
    const node=person(true,0x4599aa,3*i+1)
    scene.add(node)
    node.position.set(3*i,0,0)
    node.rotation.y=i*.4
    pose(node,{id:i+1,order:{type:'attack'}},i*150,false)
    return node
  })
  const skins=roots.map(n=>n.getObjectByName('figure'))
  const batch=()=>scene.children.find(n=>n.isInstancedMesh)
  scene.updateMatrixWorld(true)
  draw(skins.slice(0,4))
  const first=batch()
  assert.equal(first.count,4)
  let disposed=0
  first.addEventListener('dispose',()=>disposed++)
  draw(skins)
  assert.equal(disposed,1)
  const mesh=batch()
  assert.equal(mesh.count,5)
  function texture(material){
    const shader={uniforms:{},vertexShader:'#include <skinning_pars_vertex>',fragmentShader:''}
    material.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/gl_InstanceID/)
    assert.match(shader.vertexShader,/transpose\(mat4/)
    assert.equal(shader.vertexShader.match(/texelFetch/g).length,3)
    return shader.uniforms.jointRows.value
  }
  const rows=texture(mesh.material)
  assert.equal(texture(mesh.customDepthMaterial),rows)
  for(const [i,skin] of skins.entries()){
    assert.equal(skin.visible,false)
    const {bones,boneInverses}=skin.skeleton
    assert.equal(rows.image.width,bones.length*3)
    for(const [j,bone] of bones.entries()){
      const offset=(i*bones.length+j)*12
      const expected=new Matrix4().multiplyMatrices(bone.matrixWorld,boneInverses[j])
      const packed=rows.image.data.slice(offset,offset+12)
      const actual=new Matrix4().set(...packed,0,0,0,1)
      assert.deepEqual(new Float32Array(actual.elements),new Float32Array(expected.elements))
    }
  }
  const ray=new Raycaster(new Vector3(0,1.3,4),new Vector3(0,0,-1))
  assert.ok(ray.intersectObject(skins[0]).length)
  rows.addEventListener('dispose',()=>disposed++)
  for(const n of roots.slice(0,2))detail(n,12)
  draw(skins)
  assert.equal(batch(),undefined)
  assert.ok(skins.every(s=>s.visible))
  assert.equal(disposed,2)
  for(const root of roots)releaseRig(root)
})

test('packed palettes retain every moving joint when the instance order changes',()=>{
  const scene=new Scene(),draw=crowd(scene)
  const units=Array.from({length:7},(_,i)=>person(true,0x457289,i*3,'rifle'))
  scene.add(...units)
  for(const [frame,distance] of [74,36,12,74].entries()){
    units.reverse()
    const skins=units.map((unit,i)=>{
      unit.position.set(i*.3-4,2-i*.6,frame*2)
      unit.rotation.set(.15*i,.4*frame,.12)
      unit.scale.set(1+.02*i,.9,1.1)
      detail(unit,distance)
      pose(unit,{id:i,order:{type:'attack'}},frame*227+i*41,frame%2===0)
      return unit.getObjectByName('figure')
    })
    scene.updateMatrixWorld(true)
    draw(skins)
    const batch=scene.children.find(n=>n.isInstancedMesh)
    const shader={uniforms:{},vertexShader:'#include <skinning_pars_vertex>',fragmentShader:''}
    batch.material.onBeforeCompile(shader)
    const {width,height,data}=shader.uniforms.jointRows.value.image
    assert.equal(height,8)
    assert.equal(width,skins[0].skeleton.bones.length*3)
    for(const [i,skin] of skins.entries()){
      skin.skeleton.update()
      for(let j=0;j<width/3;j++){
        const start=i*width*4+j*12
        const packed=new Matrix4().set(...data.slice(start,start+12),0,0,0,1)
        assert.deepEqual(new Float32Array(packed.elements),skin.skeleton.boneMatrices.slice(j*16,j*16+16))
      }
    }
  }
  draw([])
  units.forEach(releaseRig)
})

test('WASM batches retain exact joints across texture pages, reordering and equipment changes',()=>{
  const units=Array.from({length:135},(_,i)=>person(true,0x457289,i*3,'bow'))
  const scene=new Scene(),draw=crowd(scene)
  scene.add(...units)
  const skins=units.map(n=>n.getObjectByName('figure'))
  assert.equal(skins[0].skeleton.boneInverses,skins[1].skeleton.boneInverses)
  assert.notEqual(skins[0].skeleton.bones[0],skins[1].skeleton.bones[0])
  // A separately bound instance with the same geometry splits the page.
  skins[65].skeleton.boneInverses=skins[65].skeleton.boneInverses.map(m=>m.clone())
  skins[65].skeleton.boneInverses[0].makeRotationY(.35)
  for(const [frame,count] of [135,64,65,127,128,129,4].entries()){
    skins.reverse()
    for(const [i,n] of units.entries()){
      detail(n,[11,40,75][frame%3])
      n.position.set(i*.3-4,2-i*.6,frame*2)
      n.rotation.set(.15*i,.4*frame,.12)
      n.scale.set(1+.02*i,.9,1.1)
      pose(n,{id:i,order:{type:'attack'}},frame*227+i*41,frame%2===0)
    }
    scene.updateMatrixWorld(true)
    draw(skins.slice(0,count))
    const batch=scene.children.find(n=>n.isInstancedMesh)
    assert.equal(batch.count,count)
    const shader={uniforms:{},vertexShader:'#include <skinning_pars_vertex>',fragmentShader:''}
    batch.material.onBeforeCompile(shader)
    const {width,data}=shader.uniforms.jointRows.value.image
    const expected=new Float32Array(count*width*4)
    for(let i=0;i<count;i++){
      const skeleton=skins[i].skeleton
      skeleton.update()
      for(let j=0;j<skeleton.bones.length;j++)for(let row=0;row<3;row++)for(let col=0;col<4;col++){
        expected[i*width*4+j*12+row*4+col]=skeleton.boneMatrices[j*16+col*4+row]
      }
    }
    assert.deepEqual(data.subarray(0,expected.length),expected)
  }
  draw([])
  units.forEach(releaseRig)
})

test('Rust hierarchy propagation matches Three.js without bone updateMatrixWorld and syncs unbatched figures',()=>{
  const noop=()=>{}
  const units=Array.from({length:10},(_,i)=>person(true,0x457289,i*3,i<6?'rifle':'bow'))
  const scene=new Scene(),draw=crowd(scene)
  scene.add(...units)
  const skins=units.map(n=>n.getObjectByName('figure'))
  // Disable Three.js matrix propagation on bone branches, just like crowded mode in view.js.
  for(const n of units){
    n.userData.bonesAuto=false
    for(let b=0;b<3;b++)n.children[b].updateMatrixWorld=noop
  }
  for(let frame=0;frame<3;frame++){
    for(const [i,n] of units.entries()){
      detail(n,[11,40,75][frame%3])
      n.position.set(i*.5-2,1.2-i*.1,frame*3)
      n.rotation.set(.1*i,.3*frame,.08)
      n.scale.set(1,.95+.02*i,1)
      pose(n,{id:i,order:{type:'attack'}},frame*193+i*37,frame%2===0)
      n.updateMatrixWorld(true)
    }
    // Draw 6 rifles (batched) + 3 bows (unbatched < 4).
    draw([...skins.slice(0,6),...skins.slice(6,9)])
    const batch=scene.children.find(n=>n.isInstancedMesh)
    assert.equal(batch.count,6)
    const shader={uniforms:{},vertexShader:'#include <skinning_pars_vertex>',fragmentShader:''}
    batch.material.onBeforeCompile(shader)
    const {width,data}=shader.uniforms.jointRows.value.image
    // Unbatched bows must have synchronized bone world matrices for direct SkinnedMesh rendering.
    for(const bow of units.slice(6,9)){
      assert.equal(bow.getObjectByName('figure').visible,true)
      const actual=bow.children[2].matrixWorld.elements.slice()
      for(let b=0;b<3;b++)delete bow.children[b].updateMatrixWorld
      bow.updateMatrixWorld(true)
      assert.deepEqual(actual,bow.children[2].matrixWorld.elements.slice())
      for(let b=0;b<3;b++)bow.children[b].updateMatrixWorld=noop
    }
    // Compare Rust hierarchy palette rows bit-for-bit against Three.js bone matrices.
    const expected=new Float32Array(6*width*4)
    for(let i=0;i<6;i++){
      const root=units[i]
      for(let b=0;b<3;b++)delete root.children[b].updateMatrixWorld
      root.updateMatrixWorld(true)
      const skeleton=skins[i].skeleton
      skeleton.update()
      for(let j=0;j<skeleton.bones.length;j++)for(let row=0;row<3;row++)for(let col=0;col<4;col++){
        expected[i*width*4+j*12+row*4+col]=skeleton.boneMatrices[j*16+col*4+row]
      }
      for(let b=0;b<3;b++)root.children[b].updateMatrixWorld=noop
    }
    assert.deepEqual(data.subarray(0,expected.length),expected)
  }
  draw([])
  units.forEach(releaseRig)
})

test('a transform outside the joint list still moves its descendants in a crowd',()=>{
  const scene=new Scene(),draw=crowd(scene)
  const roots=Array.from({length:4},()=>person(true,0x4599aa,2,'rifle'))
  scene.add(...roots)
  const skins=roots.map(n=>n.getObjectByName('figure'))
  for(const [i,root] of roots.entries()){
    const bone=skins[i].skeleton.bones.find(b=>b.parent!==root)
    const pivot=new Group()
    bone.parent.add(pivot)
    pivot.add(bone)
    pivot.position.x=i+.25
    root.userData.bonesAuto=false
    for(const branch of root.children.slice(0,3))branch.updateMatrixWorld=()=>{}
  }
  scene.updateMatrixWorld(true)
  draw(skins)
  const shader={uniforms:{},vertexShader:'#include <skinning_pars_vertex>',fragmentShader:''}
  scene.children.find(n=>n.isInstancedMesh).material.onBeforeCompile(shader)
  const {width,data}=shader.uniforms.jointRows.value.image
  for(const [i,root] of roots.entries()){
    for(const branch of root.children.slice(0,3))delete branch.updateMatrixWorld
    root.updateMatrixWorld(true)
    const skeleton=skins[i].skeleton
    skeleton.update()
    for(let j=0;j<skeleton.bones.length;j++)for(let row=0;row<3;row++)for(let col=0;col<4;col++){
      assert.equal(data[i*width*4+j*12+row*4+col],skeleton.boneMatrices[j*16+col*4+row])
    }
  }
  draw([])
  roots.forEach(releaseRig)
})
