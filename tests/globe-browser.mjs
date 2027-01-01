import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const rows=execFileSync('cargo',['run','--locked','--quiet','-p','earth-sim','--example','globe'],
  {encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s))
assert.equal(rows.length,48)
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
  console.log(rows.length,'native routes match Docker WASM in Chromium')
}finally{await browser.close()}
