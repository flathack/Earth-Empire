import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Scene,Vector3} from 'three'
import {riparian} from '../web/riparian.js'

const noise=(x,z)=>.5+.5*Math.sin(x*1.713+z*2.293)
const shore=(x,z)=>Math.abs(z)-4+.74*Math.sin(.63*x)
const elevation=(x,z)=>Math.min(0,.61*shore(x,z)-.13)
function render(lite=false){
  const scene=new Scene()
  const update=riparian(scene,{shore,elevation,noise,lite})
  const triangles=scene.children.reduce((sum,m)=>sum+m.count*m.geometry.index.count/3,0)
  return {scene,update,triangles}
}

test('riparian colonies follow the bank below the build line and clear the whole bridge',()=>{
  const {scene,triangles}=render()
  assert.equal(scene.children.length,5)
  assert.ok(triangles<125000)
  const matrix=new Matrix4(),point=new Vector3()
  for(const mesh of scene.children){
    assert.ok(mesh.isInstancedMesh)
    const positions=mesh.geometry.attributes.position
    const banks=new Set()
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const [x,y,z]=point.setFromMatrixPosition(matrix).toArray()
      banks.add(Math.sign(z))
      assert.ok(Math.abs(shore(x,z))<.5)
      assert.ok(Math.abs(y-elevation(x,z)+.051)<1e-5)
      for(let j=0;j<positions.count;j++){
        point.fromBufferAttribute(positions,j).applyMatrix4(matrix)
        assert.ok(Math.abs(point.x)>5.27)
        assert.ok(Math.abs(point.z)<6)
      }
    }
    assert.equal(banks.size,2)
  }
})

test('lite mode retains the same colonies with fewer triangles, animation only changes the wind clock',()=>{
  const full=render(),lite=render(true)
  assert.ok(lite.triangles<full.triangles*.35)
  assert.equal(lite.scene.children.length,full.scene.children.length)
  for(const mesh of lite.scene.children){
    const matrices=mesh.instanceMatrix.array
    const original=full.scene.getObjectByName(mesh.name)
    const anchors=new Set()
    for(let i=12;i<original.instanceMatrix.array.length;i+=16)anchors.add(original.instanceMatrix.array[i])
    for(let i=12;i<matrices.length;i+=16)assert.ok(anchors.has(matrices[i]))
  }
  const mesh=full.scene.children[0]
  const before=mesh.instanceMatrix.array.slice()
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>'}
  mesh.material.onBeforeCompile(shader)
  full.update(23.125)
  assert.equal(shader.uniforms.bankTime.value,23.125)
  assert.deepEqual(mesh.instanceMatrix.array,before)
  assert.equal(new Set(full.scene.children.map(m=>m.material)).size,1)
})
