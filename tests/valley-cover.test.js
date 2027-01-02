import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {valleyCover} from '../web/valley-cover.js'

const land=()=>({tuft:new T.BoxGeometry(),rockGeo:new T.BoxGeometry(),flowers:new T.BoxGeometry(),
  stalks:new T.MeshLambertMaterial({side:2}),rockMat:new T.MeshStandardMaterial()})
let high=3
const ground=()=>high
function build(climate,trees){
  const cover=valleyCover(new T.Group(),{width:Infinity,climate,region:new T.Vector2(1e6,0),vivid:true,closed:()=>false,level:ground},ground,42,land())
  cover.woods(trees)
  return cover
}
// Uniforms of a layer as the renderer would receive them.
function uniforms(mesh){
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:''}
  mesh.material.onBeforeCompile(shader)
  assert.match(shader.vertexShader,/plantReach/)
  return shader.uniforms
}
function plants(cover){
  const list=new Map(),m=new T.Matrix4()
  cover.groups.forEach((mesh,i)=>{
    const {plantFocus,plantReach}=uniforms(mesh)
    for(let k=0;k<mesh.count;k++){
      mesh.getMatrixAt(k,m)
      const [x,y,z]=m.elements.slice(12,15),grow=1-T.MathUtils.smoothstep(Math.hypot(x-plantFocus.value.x,y-plantFocus.value.y,z-plantFocus.value.z),.8*plantReach.value,plantReach.value)
      list.set(i+':'+[...m.elements].map(v=>v.toFixed(3)).join(),(list.get(i+':'+[...m.elements].map(v=>v.toFixed(3)).join())??0)+grow)
    }
  })
  return list
}
const forest=Array.from({length:260},(_,i)=>({position:{x:(i*37.7)%300-150,z:(i*91.3)%300-150},userData:{id:i+1}}))

for(const climate of [0,1,2,3])for(const level of [1,3])test('no plant pops while the camera moves, climate '+climate+', height '+level,()=>{
  high=level
  const cover=build(climate,forest)
  cover({x:0,z:0})
  for(const mesh of cover.groups)assert(mesh.count<mesh.instanceMatrix.count,'layer '+cover.groups.indexOf(mesh)+' is full')
  let before=plants(cover)
  assert([...before.values()].some(v=>v>.99))
  // Two steps across the distance at which the layers are laid out again.
  for(const x of [11.9,12.1,24.3]){
    cover({x,z:0})
    const after=plants(cover)
    if(x===12.1)for(const [a,b] of [[before,after],[after,before]])for(const [key,grow] of a){
      if(!b.has(key))assert(grow<.02,'a plant of size '+grow.toFixed(2)+' appears or vanishes')
    }
    before=after
  }
})
