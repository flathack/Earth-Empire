// Paired CPU benchmark comparing Three.js bone matrix propagation + world-matrix
// upload against skipped bone updates + Rust/WASM hierarchical pose propagation.
// Export the baseline crowd.js from main before running:
//   git show c8ead46:web/crowd.js | sed "s|'./kernel.js'|'../web/kernel.js'|" > build/crowd-prev.mjs
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {person,pose,detail} from '../web/people.js'
import {crowd as before} from '../build/crowd-prev.mjs'
import {crowd as after} from '../web/crowd.js'

const noop=()=>{}
const count=2048
function makeArmy(skipBones){
  const scene=new Scene()
  scene.matrixAutoUpdate=false
  scene.updateMatrix()
  const units=Array.from({length:count},(_,id)=>{
    const unit=person(true,0x4599aa,id%3,'rifle')
    unit.position.set(id%32,.02*(id%16),Math.floor(id/32))
    unit.rotation.y=.017*id
    detail(unit,75)
    pose(unit,{id,order:{type:'attack'}},250+id,false)
    if(skipBones){
      unit.userData.bonesAuto=false
      for(let b=0;b<3;b++)unit.children[b].updateMatrixWorld=noop
    }
    scene.add(unit)
    return unit
  })
  return {scene,units,skins:units.map(u=>u.getObjectByName('figure'))}
}

const a=makeArmy(false),b=makeArmy(true)
const draw=[before(a.scene),after(b.scene)]
const scenes=[a.scene,b.scene]
const skins=[a.skins,b.skins]

const textures=scene=>scene.children.filter(m=>m.isInstancedMesh).map(m=>{
  const shader={uniforms:{},vertexShader:'#include <skinning_pars_vertex>',fragmentShader:''}
  m.material.onBeforeCompile(shader)
  return shader.uniforms.jointRows.value.image.data
})

for(let i=0;i<40;i++){
  for(const k of [0,1]){
    scenes[k].updateMatrixWorld()
    draw[k](skins[k])
  }
}
const bufs=scenes.map(textures)
assert.equal(bufs[0].length,bufs[1].length)
for(let i=0;i<bufs[0].length;i++)assert.deepEqual(bufs[1][i],bufs[0][i])

const stats=arr=>[.5,.95,.99].map(q=>+arr.toSorted((x,y)=>x-y)[Math.ceil(q*arr.length)-1].toFixed(3))
const samples=[[],[]]
for(let round=0;round<200;round++){
  const ms=20000+round*20
  for(let k=0;k<2;k++){
    const idx=(round+k)%2
    const units=idx?b.units:a.units
    for(let i=0;i<count;i++)units[i].position.y=.02*((i+round)%16)
    const t0=performance.now()
    scenes[idx].updateMatrixWorld()
    draw[idx](skins[idx])
    samples[idx].push(performance.now()-t0)
  }
}
console.log(JSON.stringify({
  figures:count,
  rounds:samples[0].length,
  bytes:bufs[1].reduce((n,d)=>n+d.byteLength,0),
  before:stats(samples[0]),
  after:stats(samples[1]),
}))
