import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {roster} from '../web/infantry.js'
import {roster as archers} from '../web/archery.js'

test('Rust training lines retain both serialized rosters from 291f52d',()=>{
  const rows=[roster(),roster('AoC'),archers(),archers('AoC')]
  assert.deepEqual(rows.map(line=>line.length),[31,32,10,10])
  const hash=createHash('sha256').update(JSON.stringify(rows)).digest('hex')
  assert.equal(hash,'39e555f2262400126f283afa54b2377b8bec99740a8f66edc7ad13842d58af0a')
})
