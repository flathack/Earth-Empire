import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const rows=execFileSync('cargo',['run','--locked','--quiet','-p','earth-sim','--example','globe_field'],
  {encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s))
assert.equal(rows.length,6)

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage()
  await page.goto(new URL('/health',process.env.EARTH_URL||'http://127.0.0.1:8080').href)
  const actual=await page.evaluate(async inputs=>{
    const {instance}=await WebAssembly.instantiateStreaming(fetch('/earth_sim.wasm'))
    const k=instance.exports
    return inputs.map(([radius,seed])=>{
      const ptr=k.globe_field_audit(radius,seed)
      if(!ptr)throw Error('globe_field_audit failed for '+radius+'/'+seed)
      return [[radius,seed],[...new Uint32Array(k.memory.buffer,ptr,8)]]
    })
  },rows.map(([input])=>input))
  assert.deepEqual(actual,rows)
  console.log(rows.length,'spherical field placement, formation, combat and AI audits match native Rust in Chromium WASM')
}finally{await browser.close()}
