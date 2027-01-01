import test from 'node:test'
import assert from 'node:assert/strict'
import {LinearMipmapLinearFilter,RepeatWrapping,ShaderLib} from 'three'
import {finishes,surface} from '../web/garment.js'

test('surface shader adds material-specific micro detail without changing finish classes',()=>{
  assert.deepEqual(finishes,{
    cloth:[.94,0,1],leather:[.65,0,.26],metal:[.37,.78,.08],
    skin:[.59,0,.08],hair:[.84,0,.36],wood:[.73,0,.45],
  })
  const shader={
    vertexShader:'#include <begin_vertex>',
    fragmentShader:'#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>',
  }
  surface.onBeforeCompile(shader)
  for(const name of ['skinMask','hairMask','leatherMask','metalMask','skinPore','hairStrand','leatherGrain','metalBrush'])
    assert.match(shader.fragmentShader,new RegExp(name))
  assert.match(shader.fragmentShader,/roughnessFactor=clamp\(finishParams\.x\+\.025\*yarn/)
  assert.match(shader.fragmentShader,/metalnessFactor=finishParams\.y/)
  assert.match(shader.vertexShader,/finishParams=finish;localPoint=position/)
})

test('figure normals share a mipmapped weave and hide texture across shader variants',()=>{
  function compile(){
    const shader={...ShaderLib.standard,uniforms:{}}
    surface.onBeforeCompile(shader)
    return shader
  }
  const shader=compile()
  const map=shader.uniforms.garmentGrain.value
  assert.equal(compile().uniforms.garmentGrain.value,map)
  assert.equal(map.wrapS,RepeatWrapping)
  assert.equal(map.wrapT,RepeatWrapping)
  assert.equal(map.generateMipmaps,true)
  assert.equal(map.minFilter,LinearMipmapLinearFilter)
  const {width,height,data}=map.image
  assert.equal(data.length,width*height*4)
  // Both slope pairs must vary on both axes and mip down to a neutral normal.
  for(let i=0;i<4;i++){
    const channel=data.filter((_,index)=>index%4===i)
    const average=channel.reduce((sum,value)=>sum+value,0)/channel.length
    assert.ok(Math.abs(average-128)<.1)
    assert.ok(channel.some(value=>value<96)&&channel.some(value=>value>160))
  }
  const {vertexShader,fragmentShader}=shader
  assert.ok(vertexShader.indexOf('localPoint=position')<vertexShader.indexOf('#include <skinning_vertex>'))
  const perturb=fragmentShader.indexOf('normal=normalize(normal-gradient')
  assert.ok(perturb>fragmentShader.indexOf('#include <normal_fragment_begin>'))
  assert.ok(perturb<fragmentShader.indexOf('#include <lights_physical_fragment>'))
})

test('external fabric hook preserves existing shaders and ignores rigid armour',async()=>{
  const {dressImported,windTime}=await import('../web/garment.js')
  for(const figureId of ['villager-s1-f1','costume-5-m','priest','tank']){
    const material=surface.clone()
    const mesh={material,userData:{figureId}}
    dressImported(mesh)
    dressImported(mesh)
    const shader={...ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.windTime,figureId==='tank'?undefined:windTime)
    assert.equal(shader.vertexShader.split('float stride=').length,figureId==='tank'?1:2)
  }
})
