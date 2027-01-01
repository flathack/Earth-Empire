// Run after the Blender command in docs/modelle/lieferung.md.
import assert from 'node:assert/strict'
import {readFile,stat} from 'node:fs/promises'
import {inspect} from '../tools/assets/inspect-building.mjs'

const folder='build/prepared/market'
const info=JSON.parse(await readFile(folder+'/preparation.json','utf8'))
assert.equal(info.ground,-.181)
assert.equal(info.height,8.6)
const {levels}=await inspect('market',folder)
let previous=(await stat('assets/models/market/market.glb')).size
for(const [i,r] of levels.entries()){
  assert.equal(r.error,undefined)
  assert.deepEqual(r.notes,['Fehlende Textur: aoMap'])
  assert.ok(Math.abs(r.size[1]-8.6)<.05)
  assert.ok(Math.abs(r.min[1])<.01)
  assert.equal(r.triangles,info.levels[i].triangles)
  assert.ok(r.triangles<=[60000,30000,15000,8000][i]+10)
  assert.equal(r.textures.length,3)
  assert.ok(r.textures.every(t=>t.width===2048>>i&&t.height===2048>>i))
  assert.ok(r.bytes<previous)
  previous=r.bytes
  console.log(r.file,r.triangles,r.bytes,r.textures[0].width,r.size.map(v=>v.toFixed(3)),r.min[1])
}
