import {visibility} from '../tools/bench/river-profile.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {difference,exceedsTolerance,readRun} from '../tools/bench/river-report.mjs'

test('river comparison detects a local loss even below the global limit',()=>{
  const base=Buffer.alloc(32*18*3,90)
  const frame=Buffer.from(base)
  assert.equal(difference(base,frame,32,18).worst,0)
  for(const x of [6,7])for(const y of [10,11])frame[3*(x+32*y)]=0
  const delta=difference(base,frame,32,18)
  assert.ok(delta.mean<1)
  assert.deepEqual([delta.column,delta.row,delta.worst],[3,5,30])
  assert.equal(exceedsTolerance(delta),true)
  frame.fill(94)
  assert.equal(exceedsTolerance(difference(base,frame,32,18)),true)
  frame.fill(91)
  assert.equal(exceedsTolerance(difference(base,frame,32,18)),false)
  assert.throws(()=>difference(base,frame.subarray(1),32,18))
})

test('matrix rejects missing cameras, wrong renderer and invalid intervals',t=>{
  const dir=mkdtempSync(join(tmpdir(),'river-report-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const frames=['town','bank-wide','bank-mid','shore'].map(name=>({name,distance:38,fps:60,p95:16.7}))
  const write=rows=>writeFileSync(join(dir,'frames.jsonl'),
    [{backend:'Gl ANGLE'},...rows].map(row=>JSON.stringify(row)).join('\n'))
  write(frames)
  assert.deepEqual(readRun(dir,'gl').frames,frames)
  assert.throws(()=>readRun(dir,'gpu'))
  writeFileSync(join(dir,'failure.json'),'{}')
  assert.throws(()=>readRun(dir,'gl'),/Failed run/)
  rmSync(join(dir,'failure.json'))
  write(frames.slice(1))
  assert.throws(()=>readRun(dir,'gl'))
  frames[1].p95=0
  write(frames)
  assert.throws(()=>readRun(dir,'gl'))
})

test('lossless river IDs separate out-of-frustum, covered and visible instances',()=>{
  const pixels=Buffer.from([0,0,0, 5,0,0, 5,0,0, 5,1,0])
  assert.deepEqual(visibility(pixels,300,17),{visible:2,withoutPixel:15,culled:283})
  assert.throws(()=>visibility(pixels,255,17))
  assert.throws(()=>visibility(pixels,300,1))
  assert.throws(()=>visibility(pixels,65536,17))
  assert.throws(()=>visibility(Buffer.from([2,0,1]),5,3))
  assert.throws(()=>visibility(Buffer.alloc(6),5,3))
})
