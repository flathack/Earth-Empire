import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const rows=execFileSync('cargo',['run','--locked','--quiet','-p','earth-sim','--example','globe'],
  {encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s))
assert.equal(rows.length,48)
const surface=execFileSync('cargo',['run','--locked','--quiet','-p','earth-sim','--example','surface'],
  {encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s))
assert.equal(surface.length,144)
assert.deepEqual(new Set(surface.map(row=>row[2]?.[3]??-1)),new Set([-1,0,1]))
const camps=execFileSync('cargo',['run','--locked','--quiet','-p','earth-sim','--example','camps'],
  {encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s))
assert.equal(camps.length,20)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage()
  await page.goto(new URL('/health',process.env.EARTH_URL||'http://127.0.0.1:8080').href)
  const actual=await page.evaluate(async inputs=>{
    const {instance}=await WebAssembly.instantiateStreaming(fetch('/earth_sim.wasm'))
    const k=instance.exports
    const read=ptr=>{
      if(!ptr)throw Error('Valid surface route rejected')
      return [...new Float64Array(k.memory.buffer,ptr,7)]
    }
    return inputs.map(([radius,angle,metres])=>{
      const step=read(k.globe_step(1,radius,1,0,0,0,1,0,angle,metres))
      const target=read(k.globe_approach(1,radius,...step.slice(0,6),1,0,0,1,32))
      return [step,target]
    })
  },rows.map(([input])=>input))
  assert.deepEqual(actual,rows.map(([,step,target])=>[step,target]))
  const terrain=await page.evaluate(async inputs=>{
    const {instance}=await WebAssembly.instantiateStreaming(fetch('/earth_sim.wasm'))
    const k=instance.exports
    return inputs.map(([id,radius,seed,up,budget])=>{
      const height=k.globe_height(id,radius,seed,...up)
      const ptr=k.globe_walk(id,radius,seed,...up,0,0,1,budget)
      if(!ptr)return [height,null]
      const v=[...new Float64Array(k.memory.buffer,ptr,8)]
      return [height,[v.slice(0,3),v.slice(3,6),v[6],v[7]]]
    })
  },surface.map(([input])=>input))
  assert.deepEqual(terrain,surface.map(([,height,walk])=>[height,walk]))
  const starts=await page.evaluate(async inputs=>{
    const {instance}=await WebAssembly.instantiateStreaming(fetch('/earth_sim.wasm'))
    const k=instance.exports
    return inputs.map(args=>{
      const ptr=k.globe_camps(...args)
      return ptr?[...new Float64Array(k.memory.buffer,ptr,args[3]*175)]:null
    })
  },[...camps.map(([input])=>input),[0,384,42,9],[0,384,42,0],[0,0,42,1]])
  assert.deepEqual(starts,[...camps.map(([,values])=>values),null,null,null])
  console.log(camps.length,'camp layouts match native Rust')
  console.log(surface.length,'terrain samples and walks match native Rust')
  console.log(rows.length,'native routes match Docker WASM in Chromium')
}finally{await browser.close()}
