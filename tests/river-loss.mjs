// Run with the benchmark WASM built and the Docker server running.
// The negative case must not dispatch another camera or write valid timings.
import {spawnSync} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'river-loss-'))
try{
  const path=join(dir,'900-gl-1')
  mkdirSync(path)
  for(const name of ['900.json','720.json','900-gl-1/frames.jsonl'])writeFileSync(join(dir,name),'old')
  const env={...process.env,RIVER_OUT:dir,RIVER_TEST_LOSS:'1'}
  delete env.VK_DRIVER_FILES
  delete env.CHROMIUM
  const result=spawnSync('bash',['tools/bench/river-radeon.sh'],{env,encoding:'utf8',timeout:90000})
  assert.equal(result.status,1,result.stderr||result.stdout)
  const report=JSON.parse(readFileSync(join(path,'failure.json'),'utf8'))
  assert.match(report.device,/swiftshader/i)
  assert.equal(report.reason,'device-loss')
  assert.equal(report.stage,'loss-test')
  assert.equal(report.completed,0)
  for(const name of ['900.json','720.json','900-gl-1/frames.jsonl','900-gpu-1'])
    assert.equal(existsSync(join(dir,name)),false,name)
  console.log('Isolated context loss stopped the matrix before the first measurement')
  const gpu=spawnSync(process.execPath,['tools/bench/river.mjs','gpu'],{env,encoding:'utf8',timeout:90000})
  assert.equal(gpu.status,1,gpu.stderr||gpu.stdout)
  const lost=JSON.parse(readFileSync(join(dir,'failure.json'),'utf8'))
  assert.equal(lost.mode,'gpu')
  assert.equal(lost.device?.[2],true,gpu.stderr)
  assert.equal(lost.stage,'loss-test')
  assert.equal(lost.reason,'device-loss')
  assert.equal(lost.completed,0)
  assert.equal(existsSync(join(dir,'frames.jsonl')),false)
  console.log('Rust detected the isolated WebGPU device loss')
}finally{rmSync(dir,{recursive:true,force:true})}
