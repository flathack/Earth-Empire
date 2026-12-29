// Compare every tick of the AoC Epoch XV, Space & Civilization Powers fixture
// between native Rust and Chromium WebAssembly, and verify exported kernel checks.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {chromium} from 'playwright'

const target='wasm32-unknown-unknown'
const args=['--locked','--release','-p','earth-sim','--example','orbit']
const native=execFileSync('cargo',['run',...args],{encoding:'utf8'}).trim().split('\n').map(JSON.parse)
execFileSync('cargo',['build',...args,'--target',target])
execFileSync('node',['tools/build-kernel.mjs'])
const root=JSON.parse(execFileSync('cargo',['metadata','--locked','--no-deps','--format-version','1'])).target_directory
const exampleWasm=readFileSync(join(root,target,'release','examples','orbit.wasm'),'base64')
const kernelWasm=readFileSync(new URL('../web/earth_sim.wasm',import.meta.url),'base64')

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage()
  if(process.env.EARTH_URL)await page.goto(process.env.EARTH_URL+'/health')
  const {traces,meta}=await page.evaluate(async({exampleData,kernelData})=>{
    const decode=data=>Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    const {instance:{exports:ex}}=await WebAssembly.instantiate(decode(exampleData))
    const traces=[0,1].map(mode=>{
      const ptr=ex.orbit_trace(mode)
      return Array.from({length:121},(_,t)=>Array.from(new Uint32Array(ex.memory.buffer,ptr+32*t,8)))
    })
    const {instance:{exports:k}}=await WebAssembly.instantiate(decode(kernelData))
    const powers=Array.from({length:23},(_,i)=>({
      id:i+1,
      ee:k.civ_power_id(0,i+1),
      aoc:k.civ_power_id(1,i+1),
      min:k.civ_power_min_epoch(1,i+1),
      max:k.civ_power_max_epoch(1,i+1),
      dur:k.civ_power_duration(1,i+1),
      cd:k.civ_power_cooldown(1,i+1),
    }))
    const docks={
      borderAoc15:!!k.space_dock_valid(1,15,-16,0),
      borderEe15:!!k.space_dock_valid(0,15,-16,0),
      borderAoc14:!!k.space_dock_valid(1,14,-16,0),
      inland:!!k.space_dock_valid(1,15,-40,0),
      lakeShore:!!k.space_dock_valid(1,15,-42,0),
      deepSpace:!!k.space_dock_valid(1,15,0,0),
    }
    const repair={
      epoch:k.space_dock_repair_epoch(),
      ticks:k.space_dock_repair_ticks(),
      gold:k.space_dock_repair_cost(0),
      iron:k.space_dock_repair_cost(1),
      unknown:k.space_dock_repair_cost(2),
      aoc15:!!k.space_dock_repair_enabled(1,15),
      ee15:!!k.space_dock_repair_enabled(0,15),
      aoc14:!!k.space_dock_repair_enabled(1,14),
      rate:k.space_dock_repair_rate(0),
      upgradedRate:k.space_dock_repair_rate(1),
      radius:k.space_dock_repair_radius(0),
      upgradedRadius:k.space_dock_repair_radius(1),
    }
    return {traces,meta:{version:k.orbit_version(),powers,docks,repair}}
  },{exampleData:exampleWasm,kernelData:kernelWasm})

  assert.deepEqual(traces,native)
  // Mode 0: Digital Age Spy Satellite & AoC -> EE profile switch isolation.
  assert.deepEqual(traces[0][20],[20,1,13,9,1,1,0,0])
  assert.deepEqual(traces[0][35],[35,1,13,9,1,1,1,1])
  assert.deepEqual(traces[0][60],[60,0,13,0,0,0,1,1])
  // Mode 1: Space Age end-to-end state transitions.
  assert.equal(traces[1][0][3],0) // embarked in space transport
  assert.equal(traces[1][25][3],2) // disembarked onto Planet Beta
  assert.equal(traces[1][30][5],1) // strategic missile intercepted by Anti-Missile Battery
  assert.equal(traces[1][40][6],4) // Orbital Station morale aura (+3 over base 1)
  assert.equal(traces[1][90][6],1) // Orbital Station destroyed -> back to base 1
  assert.equal(traces[1][100][7],120) // Meteor Storm 4 x 25 dmg after Prophet died
  assert.ok(traces[1][120][1]>traces[1][0][1]) // Robotic Farm passive food income
  assert.ok(traces[1][120][2]>traces[1][50][2]) // Hospital-upgraded Space Dock repair
  assert.ok(traces[1][20][4]<90) // Space Turret engaged fighter in range

  assert.equal(meta.version,1)
  assert.equal(meta.powers.length,23)
  for(const p of meta.powers){
    assert.equal(p.ee,0)
    assert.equal(p.aoc,p.id)
    assert.ok(p.min>=1&&p.min<=p.max&&p.max<=15&&p.cd>0)
  }
  assert.deepEqual(meta.docks,{
    borderAoc15:true,borderEe15:false,borderAoc14:false,
    inland:false,lakeShore:false,deepSpace:false,
  })
  assert.deepEqual(meta.repair,{
    epoch:15,ticks:50,gold:250,iron:250,unknown:0,
    aoc15:true,ee15:false,aoc14:false,
    rate:4,upgradedRate:8,radius:8,upgradedRadius:11,
  })
  console.log('orbit digital+isolation',traces[0].length,'matching ticks',browser.version())
  console.log('orbit space-age',traces[1].length,'matching ticks',browser.version())
}finally{await browser.close()}
