// Run from the repository root with the separate study directory as argument.
// The two modules have independent WebAssembly instances and terrain caches.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createGame} from '../src/sim.js'

const {createGame:rotated}=await import(pathToFileURL(resolve(process.argv[2],'src/sim.js')))
const rows=readFileSync('docs/bench/island-bias-218.jsonl','utf8').trim().split('\n').map(line=>JSON.parse(line))
assert.equal(rows.length,108)
for(const {seed,profile,difficulty} of rows){
  const settings={mapType:'generated',terrainKind:5,mapSize:0,seed,profile,difficulty,startEpoch:3,stock:'river'}
  const regular=createGame(2,settings)
  const experiment=rotated(2,settings)
  const town=regular.entities[24]
  assert.equal(town.type,'town')
  assert.equal(town.owner,1)
  for(let i=25;i<48;i++){
    const before=regular.entities[i],after=experiment.entities[i]
    // 90° extra about the second town. Compare before undoing the two
    // coordinates so deepEqual can cover every other initial-state field.
    const expectedX=town.x-(before.z-town.z)
    const expectedZ=town.z+(before.x-town.x)
    assert.ok(Math.hypot(after.x-expectedX,after.z-expectedZ)<1e-12)
    assert.ok(Math.hypot(after.x+regular.entities[i-24].x,after.z+regular.entities[i-24].z)<1e-12)
    after.x=before.x
    after.z=before.z
  }
  assert.deepEqual(experiment,regular)
}
console.log(rows.length,'setups differ only by rotation of the 23 objects around town 2')
