// Compare every tick of the Air Defense & Strategic Strikes fixture (#75)
// between native Rust and Chromium WebAssembly, and verify exported kernel rules.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {chromium} from 'playwright'

const target='wasm32-unknown-unknown'
const args=['--locked','--release','-p','earth-sim','--example','strategic']
const native=execFileSync('cargo',['run',...args],{encoding:'utf8'}).trim().split('\n').map(JSON.parse)
execFileSync('cargo',['build',...args,'--target',target])
execFileSync('node',['tools/build-kernel.mjs'])
const root=JSON.parse(execFileSync('cargo',['metadata','--locked','--no-deps','--format-version','1'])).target_directory
const exampleWasm=readFileSync(join(root,target,'release','examples','strategic.wasm'),'base64')
const kernelWasm=readFileSync(new URL('../web/earth_sim.wasm',import.meta.url),'base64')

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage()
  if(process.env.EARTH_URL)await page.goto(process.env.EARTH_URL+'/health')
  const {traces,meta}=await page.evaluate(async({exampleData,kernelData})=>{
    const decode=data=>Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    const {instance:{exports:ex}}=await WebAssembly.instantiate(decode(exampleData))
    const traces=[0,1].map(mode=>{
      const ptr=ex.strategic_trace(mode)
      return Array.from({length:121},(_,t)=>Array.from(new Uint32Array(ex.memory.buffer,ptr+32*t,8)))
    })
    const {instance:{exports:k}}=await WebAssembly.instantiate(decode(kernelData))
    return {
      traces,
      meta:{
        version:k.strategic_version(),
        epochs:[0,1,2,3].map(i=>k.aa_epoch(i)),
        ranges:[0,1,2,3].map(i=>k.aa_range(i)),
        sights:[0,1,2,3].map(i=>k.aa_sight(i)),
        stingerVsFighter:[k.aa_damage(1,0,0),k.aa_damage(1,0,1)],
        fighterVsBomber:[k.bomber_intercept_damage(17,0,0),k.bomber_intercept_damage(17,1,1)],
        blastEdges:[
          k.strategic_blast_damage(0,2,0),
          k.strategic_blast_damage(0,4.5,0),
          k.strategic_blast_damage(0,4.51,0),
          k.strategic_blast_damage(1,5,0),
          k.strategic_blast_damage(1,10,0),
          k.strategic_blast_damage(1,10.01,0),
        ],
      },
    }
  },{exampleData:exampleWasm,kernelData:kernelWasm})

  assert.deepEqual(traces,native)
  // Mode 0 (EE XII): Atomic bomber shot down before drop; escort bomber diverts to backup base.
  assert.equal(traces[0][120][1],0) // atomic bomber destroyed by AA
  assert.equal(traces[0][120][3],1) // escort bomber landed safely at backup airfield
  assert.equal(traces[0][120][5],1) // only conventional escort blast occurred, never atomic on target
  assert.equal(traces[0][120][6],4000) // defended town untouched
  assert.ok(traces[0][120][4]>0) // AA fired multiple salvos

  // Mode 1 (AoC XV): Ballistic missile intercepted; atomic bomber hits town & friendly unit, spares submerged sub.
  assert.equal(traces[1][120][1],1) // missile intercepted
  assert.equal(traces[1][120][2],1) // intercepted counter
  assert.equal(traces[1][120][3],1) // 1 atomic blast
  assert.equal(traces[1][120][4],800) // enemy town damaged 2000 -> 800
  assert.equal(traces[1][120][5],300) // submerged submarine untouched
  assert.equal(traces[1][120][6],0) // friendly infantry inside blast core destroyed

  assert.equal(meta.version,1)
  assert.deepEqual(meta.epochs,[10,12,12,12])
  assert.deepEqual(meta.ranges,[10,6,14,16])
  assert.deepEqual(meta.sights,[11,8,10,12])
  assert.deepEqual(meta.stingerVsFighter,[69,69])
  assert.deepEqual(meta.fighterVsBomber,[22,20])
  assert.deepEqual(meta.blastEdges,[180,90,0,1200,450,0])
  console.log('strategic EE interception',traces[0].length,'matching ticks',browser.version())
  console.log('strategic AoC strike+ABM',traces[1].length,'matching ticks',browser.version())
}finally{await browser.close()}
