import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Matrix4,Vector3,Raycaster} from 'three'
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
    return shader.uniforms.jointRows.value
  }
  const rows=texture(mesh.material)
  assert.equal(texture(mesh.customDepthMaterial),rows)
  for(const [i,skin] of skins.entries()){
    assert.equal(skin.visible,false)
    const {bones,boneInverses}=skin.skeleton
    for(const [j,bone] of bones.entries()){
      const offset=(i*bones.length+j)*16
      const expected=new Matrix4().multiplyMatrices(bone.matrixWorld,boneInverses[j])
      assert.deepEqual(rows.image.data.slice(offset,offset+16),new Float32Array(expected.elements))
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
