import assert from 'node:assert/strict'
import {createGame,step} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {kernel} from '../web/kernel.js'
import {terrainPath,worldSize} from '../web/terrain-rules.js'

// Run in a fresh Node process for each size. Include fog but no network or disk IO.
const mapSize=Number(process.argv[2]??9)
assert.ok([8,9].includes(mapSize))
const start=performance.now()
const game=createGame(8,{mapType:'generated',terrainKind:3,mapSize,seed:42})
const width=worldSize(game.settings)
let fog=updateVision(game)
const startup=performance.now()-start
const towns=game.entities.filter(e=>e.type==='town')
const distance=Math.hypot(towns[0].x-towns[4].x,towns[0].z-towns[4].z)
const pathStart=performance.now()
const obstacle=[(towns[0].x+towns[4].x)/2,(towns[0].z+towns[4].z)/2,6]
let path,slices=0
do{
  path=terrainPath(game.settings,towns[0],towns[4],false,[obstacle],[],slices++)
  assert.ok(slices<=kernel.terrain_slice_limit(mapSize)+1)
}while(path===undefined)
assert.ok(path?.length)
const routing=performance.now()-pathStart
const times=[]
for(let i=0;i<110;i++){
  const t=performance.now()
  step(game)
  fog=updateVision(game,fog)
  if(i>=10)times.push(performance.now()-t)
}
times.sort((a,b)=>a-b)
console.log(JSON.stringify({width,entities:game.entities.length,startup,routing,distance,slices,
  steps:times.length,p50:times[49],p95:times[94],max:times.at(-1),
  wasmMiB:kernel.memory.buffer.byteLength/1048576,peakRssMiB:process.resourceUsage().maxRSS/1024}))
