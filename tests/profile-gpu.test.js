import test from 'node:test'
import assert from 'node:assert/strict'
import {checkGpu} from '../tools/profile-gpu.js'

const amd='/dev/dri/renderD129',nvidia='/dev/dri/renderD128'
const vendors={[amd]:'0x1002',[nvidia]:'0x10de'}
const masked={engine:'firefox',adapter:'Radeon HD 3200 Graphics, or similar',expectedGpu:'amd'}

test('Firefox benchmarks need matching hardware behind a masked renderer',()=>{
  checkGpu(masked,{devices:[amd]},vendors)
  checkGpu({...masked,adapter:'NVIDIA GeForce GTX 980, or similar',expectedGpu:'nvidia'},
    {devices:[nvidia,'/dev/nvidia0']},vendors)
  for(const devices of [[],[nvidia],[amd,nvidia],['/dev/dri/renderD130']])
    assert.throws(()=>checkGpu(masked,{devices},vendors),/render nodes/)
  assert.throws(()=>checkGpu(masked,null,vendors),/render nodes/)
  assert.throws(()=>checkGpu({...masked,expectedGpu:'nvidia'},{devices:[nvidia]},vendors),/Expected/)
})

test('Chromium can open two devices but the chosen adapter must match',()=>{
  const report={engine:'chromium',adapter:'ANGLE (AMD, Vulkan RADV)',expectedGpu:'amd'}
  const memory={devices:[amd,nvidia]}
  checkGpu(report,memory)
  assert.throws(()=>checkGpu({...report,software:true},memory),/Expected/)
  assert.throws(()=>checkGpu({...report,adapter:'ANGLE (NVIDIA, GeForce)'},memory),/Expected/)
  checkGpu({engine:'chromium',software:true})
})
