import {Scene} from 'three'
import {person,pose,detail} from '../web/people.js'
// Run against an explicitly exported baseline from the same Three.js version.
// git show 1d2ce2d:web/crowd.js >build/crowd-old.mjs
const affine=process.env.PALETTE_BASE==='affine'
const {crowd:before}=affine?await import('../build/crowd-affine.mjs'):await import('../build/crowd-old.mjs')
import {crowd as after} from '../web/crowd.js'
import {strict as assert} from 'node:assert'
const roots=Array.from({length:2048},(_,id)=>{
  const unit=person(true,0x4599aa,id%3,'rifle')
  unit.position.set(id%32,.02*id,Math.floor(id/32))
  unit.rotation.y=.017*id
  detail(unit,75)
  pose(unit,{id,order:{type:'attack'}},250+id,false)
  unit.updateMatrixWorld(true)
  return unit.getObjectByName('figure')
})
const scenes=[new Scene(),new Scene()]
const draw=[before(scenes[0]),after(scenes[1])]
const textures=scene=>scene.children.map(m=>{
  const shader={uniforms:{},vertexShader:'#include <skinning_pars_vertex>',fragmentShader:''}
  m.material.onBeforeCompile(shader)
  return shader.uniforms.jointRows.value.image.data
})
for(const fn of draw)for(let i=0;i<60;i++)fn(roots)
const buffers=scenes.map(textures)
const sizes=buffers.map(rows=>rows.reduce((n,data)=>n+data.byteLength,0))
if(affine){
  assert.deepEqual(buffers[1],buffers[0])
  assert.equal(roots.length,2048)
}else assert.equal(sizes[0]*3,sizes[1]*4)
// Reverse the order of the two implementations each round to avoid
// giving just one of them the benefit of warm CPU caches.
const samples=[[],[]]
for(let i=0;i<400;i++)for(let j=0;j<2;j++){
  const k=(i+j)%2
  const start=performance.now()
  draw[k](roots)
  samples[k].push(performance.now()-start)
}
console.log(JSON.stringify({sizes,ms:samples.map(a=>[.5,.95,.99].map(p=>a.toSorted((a,b)=>a-b)[Math.ceil(p*a.length)-1]))}))
