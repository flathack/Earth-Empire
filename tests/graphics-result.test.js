import test from 'node:test'
import assert from 'node:assert/strict'
import {graphicsResult} from '../tools/graphics-result.mjs'
const pair={device:'ANGLE (AMD, Vulkan (RADV))',events:[],complete:true,
  angle:'(gl=egl-angle,angle=vulkan)',compositing:'disabled_software',webgl:'enabled_readback',
  results:[12,38].map(distance=>({count:20,distance,fps:59.899,p95:16.68}))}
const measure=(data,signals={})=>graphicsResult('vulkan-flag-screenshot',{...pair,...data},{status:0,...signals})

test('AMD hardware readback with software compositing remains measurable',()=>{
  assert.deepEqual(measure({}),{ok:true,failures:[],results:[[20,12,59.9,16.68],[20,38,59.9,16.68]]})
})
test('recovered contexts, mismatched ANGLE and incomplete runs publish no frame rates',()=>{
  for(const [data,signals,reason] of [
    [{events:['webglcontextlost','webglcontextrestored']},{},'webgl-event'],
    [{angle:'(gl=egl-angle,angle=swiftshader)'},{},'software'],
    [{angle:'(gl=egl-angle,angle=opengl)'},{},'angle-mismatch'],
    [{results:[pair.results[0],pair.results[0]]},{},'invalid-series'],
    [{results:pair.results.slice(0,1)},{},'invalid-series'],
    [{},{status:null},'incomplete'],[{},{gpuExit:true},'gpu-exit'],[{},{driverLost:true},'device-lost']
  ]){
    const result=measure(data,signals)
    assert.equal(result.ok,false)
    assert.ok(result.failures.includes(reason))
    assert.equal(result.results,undefined)
  }
})
