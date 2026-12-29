// Run from tools/bench after wgpu/matrix.sh. Compare the final canvas of
// each backend with Three.js WebGL on the same GPU, browser and repetition.
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
import {basename} from 'node:path'

const read=path=>JSON.parse(readFileSync(path,'utf8'))
function proof(file,reference){
  const comparison=spawnSync('magick',['compare','-metric','RMSE',file,reference,'null:'],{encoding:'utf8'})
  assert([0,1].includes(comparison.status),comparison.stderr||'ImageMagick 7 required')
  const rmse=Number(comparison.stderr.match(/\(([\d.e+-]+)\)/i)?.[1])
  assert(Number.isFinite(rmse),'Missing RMSE for '+file)
  const sha256=createHash('sha256').update(readFileSync(file)).digest('hex')
  return {sha256,reference:basename(reference),rmse}
}
const rows=[]
for(const run of ['a','b'])for(const gpu of ['nvidia','amd']){
  const icd=basename(gpu==='amd'?process.env.AMD_ICD??'radeon_icd':process.env.NVIDIA_ICD??'nvidia_icd','.json')
  const base='rust-'+run+'-'
  for(const engine of ['chromium','firefox']){
    const prefix=base+(engine==='firefox'?'firefox-':'')+'hardware-'+icd+'-'
    for(const api of ['gl','gpu'])for(const name of ['wgpu','three','babylon']){
      const id=prefix+name+'-'+api,file='output/'+id
      const failed=existsSync(file+'.error.json')
      const row=read(file+(failed?'.error.json':'.json'))
      assert.equal(row.id,id)
      assert.equal(row.engine,engine)
      assert.equal(row.expectedGpu,gpu)
      if(failed){
        assert(engine==='firefox'&&api==='gpu'&&row.error.includes('No WebGPU adapter'))
        rows.push(row)
        continue
      }
      assert.equal(row.ms.length,60)
      // A late Firefox callback and the following one can share the same
      // millisecond. Retain the pair and flag it instead of filtering samples.
      row.zeroIntervals=row.ms.filter(t=>t===0).length
      assert(row.ms.every(t=>Number.isFinite(t)&&t>=0))
      assert(row.p50>0&&(row.zeroIntervals===0||engine==='firefox'))
      assert(row.firstFrameMs>0&&row.memory.rssKiB>0)
      const times=row.ms.toSorted((a,b)=>a-b)
      assert.equal(row.p50,times[29])
      assert.equal(row.p95,times[56])
      assert.deepEqual(row.triangles,[420,12152,267200])
      if(name==='wgpu')assert(row.backend.startsWith(api==='gpu'?'BrowserWebGpu':'Gl '))
      rows.push({...row,...proof(file+'.jpg','output/'+prefix+'three-gl.jpg')})
    }
  }
  const id=base+'godot-'+gpu
  const native=read('output/'+id+'.json')
  assert.equal(native.renderer,'gl_compatibility')
  assert.equal(native.primitives,279772)
  assert.equal(native.frames,60)
  assert.match(native.device,gpu==='amd'?/AMD/:/NVIDIA/)
  rows.push({id,...native,...proof('output/'+id+'.png','output/'+base+'hardware-'+icd+'-three-gl.jpg')})
}
for(const row of rows)console.log(JSON.stringify(row,(_,v)=>typeof v==='number'?+v.toFixed(7):v))
