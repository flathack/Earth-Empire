// Run from the repository root after two launches per backend. ImageMagick
// decodes the same 8-bit RGB channels for both Chromium JPEG encoders.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const cameras=['town','bank-wide','bank-mid','shore']
const width=1600,height=900
function pixels(path,w,h,reduced=false){
  const size=execFileSync('magick',['identify','-format','%wx%h',path],{encoding:'utf8'})
  assert.equal(size,w+'x'+h,path)
  const resize=reduced?['-resize','320x180']:[]
  return execFileSync('magick',[path,...resize,'-depth','8','rgb:-'],{maxBuffer:w*h*4})
}

// Global means alone can hide a missing object or a broken strip of water.
export function difference(a,b,w=width,h=height){
  assert.ok(w>0&&h>0&&w%16===0&&h%9===0,'Expected complete tiles')
  assert.equal(a.length,w*h*3)
  assert.equal(b.length,a.length)
  const blocks=new Float64Array(16*9)
  let sum=0
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++){
    let delta=0
    for(let i=0;i<3;i++,k++)delta+=Math.abs(a[k]-b[k])
    blocks[Math.floor(y*9/h)*16+Math.floor(x*16/w)]+=delta
    sum+=delta
  }
  const peak=Math.max(...blocks),index=blocks.indexOf(peak)
  return {mean:sum/a.length,worst:peak*blocks.length/a.length,column:index%16,row:Math.floor(index/16)}
}

export function exceedsTolerance({mean,worst}){
  return mean>3||worst>15
}

export function readRun(path,api){
  assert.ok(!existsSync(path+'/failure.json'),'Failed run: '+path)
  const [header,...frames]=readFileSync(path+'/frames.jsonl','utf8').trim().split('\n').map(JSON.parse)
  assert.match(header.backend,api==='gpu'?/^BrowserWebGpu/:/^Gl /,path)
  assert.deepEqual(frames.map(f=>f.name),cameras,path)
  for(const f of frames)for(const key of ['fps','p95','distance']){
    assert.ok(Number.isFinite(f[key])&&f[key]>0,path+' '+f.name+' '+key)
  }
  return {header,frames,path}
}

export function report(prefix){
  const runs=[],failures=[],below30=[]
  let first
  for(const pass of [1,2]){
    const gpu=readRun(prefix+'-gpu-'+pass,'gpu')
    const gl=readRun(prefix+'-gl-'+pass,'gl')
    first??={gpu:gpu.header,gl:gl.header}
    assert.deepEqual(gpu.header,first.gpu)
    assert.deepEqual(gl.header,first.gl)
    const {device,backend,...scene}=gpu.header
    for(const [key,value] of Object.entries(scene))assert.deepEqual(gl.header[key],value,key)
    assert.ok(gl.header.device.toLowerCase().includes(device[0].toLowerCase()),'GPU vendor mismatch')
    const {width:w,height:h,intervals}=scene
    assert.ok((w===1600&&h===900)||(w===1280&&h===720),'Unexpected frame size')
    assert.equal(intervals,90,'Quick runs are not benchmark results')
    for(const [i,name] of cameras.entries()){
      assert.equal(gpu.frames[i].distance,gl.frames[i].distance)
      const left=gpu.path+'/'+name+'.jpg',right=gl.path+'/'+name+'.jpg'
      const a=pixels(left,w,h),b=pixels(right,w,h)
      // Compare both backends at full resolution. Only for cross-resolution
      // references use the common integer reduction (4:1 vs 5:1).
      const reduced=w!==width
      const reference=pixels('docs/bilder/fluss59/'+name+'.jpg',width,height,reduced)
      const compare=(path,data)=>reduced?
        difference(pixels(path,w,h,true),reference,320,180):difference(data,reference)
      const comparisons={between:difference(a,b,w,h),gpuReference:compare(left,a),glReference:compare(right,b)}
      for(const [pair,d] of Object.entries(comparisons)){
        if(exceedsTolerance(d))failures.push({pass,name,pair,...d})
      }
      for(const [api,run] of Object.entries({gpu,gl})){
        if(run.frames[i].fps<30)below30.push({pass,name,api,fps:run.frames[i].fps})
      }
      runs.push({pass,name,gpu:gpu.frames[i],gl:gl.frames[i],...comparisons})
    }
  }
  return {hardware:first,runs,failures,below30}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=report(process.argv[2]??'build/river')
  console.log(JSON.stringify(result,null,2))
  if(result.failures.length)process.exitCode=1
}
