import test from 'node:test'
import assert from 'node:assert/strict'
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
