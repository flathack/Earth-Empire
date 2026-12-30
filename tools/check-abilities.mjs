// Compare every tick of a controlled encounter. The separate WASM example
// adds neither debug commands nor a test interface to the live game.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {chromium} from 'playwright'

const target='wasm32-unknown-unknown'
const args=['--locked','--release','-p','earth-sim','--example','abilities']
const native=execFileSync('cargo',['run',...args],{encoding:'utf8'}).trim().split('\n').map(JSON.parse)
execFileSync('cargo',['build',...args,'--target',target])
const root=JSON.parse(execFileSync('cargo',['metadata','--locked','--no-deps','--format-version','1'])).target_directory
const wasm=readFileSync(join(root,target,'release','examples','abilities.wasm'),'base64')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu']})
try{
  const page=await browser.newPage()
  if(process.env.EARTH_URL)await page.goto(process.env.EARTH_URL+'/health')
  const result=await page.evaluate(async data=>{
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    const {instance:{exports:k}}=await WebAssembly.instantiate(bytes)
    return Array.from({length:4},(_,i)=>{
      const ptr=k.ability_trace(i>>1,i&1)
      return Array.from({length:121},(_,t)=>Array.from(new Uint32Array(k.memory.buffer,ptr+24*t,6)))
    })
  },wasm)
  assert.deepEqual(result,native)
  for(const [i,trace] of result.entries()){
    assert.deepEqual(trace[0],[0,84,2,1,i%2?30:60,100])
    // At 9 m the first upgrade interrupts the cast just before it lands.
    assert.ok(trace.slice(0,120).every(row=>row[3]===1))
    assert.deepEqual(trace[120],[120,89,2,0,i%2?54:84,i%2?76:82])
    console.log(i<2?'EE':'AoC',i%2?'quake':'storm',trace.length,'matching ticks',browser.version())
  }
}finally{await browser.close()}
