import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const rows=execFileSync('cargo',['run','--locked','--quiet','-p','earth-sim','--example','multi_body'],
  {encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s))
assert.equal(rows.length,4)

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage()
  await page.goto(new URL('/health',process.env.EARTH_URL||'http://127.0.0.1:8080').href)
  const actual=await page.evaluate(async seeds=>{
    const {instance}=await WebAssembly.instantiateStreaming(fetch('/earth_sim.wasm'))
    const k=instance.exports
    return seeds.map(seed=>{
      const transits=[
        k.multi_body_transit_ticks(0,1),
        k.multi_body_transit_ticks(1,2),
        k.multi_body_transit_ticks(0,2),
      ]
      const ptr=k.multi_body_audit(seed)
      if(!ptr)throw Error('multi_body_audit rejected seed '+seed)
      const words=[...new Uint32Array(k.memory.buffer,ptr,12)]
      const ageHash=BigInt.asUintN(64,k.globe_age_audit(seed))
      if(!ageHash)throw Error('age audit rejected seed '+seed)
      return [seed,transits,words,ageHash.toString()]
    })
  },rows.map(([seed])=>seed))
  assert.deepEqual(actual,rows)
  console.log(rows.length,'multi-body planetary audits match native Rust in Chromium WASM')
}finally{await browser.close()}
