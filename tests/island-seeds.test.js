import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'

test('island majorities count each map once and preserve undecided cases',()=>{
  const output=execFileSync(process.execPath,['tools/island-seeds.mjs'],{encoding:'utf8'})
  const rows=output.trim().split('\n').map(line=>JSON.parse(line))
  assert.equal(rows.length,14)
  const counts=row=>[row.first,row.second,row.split,row.open]
  for(const row of rows)
    assert.equal(counts(row).reduce((a,b)=>a+b),row.group==='original'?6:12)
  assert.deepEqual(rows.filter(r=>r.variant==='bias').map(counts),[[1,5,0,0],[4,4,2,2]])
  assert.deepEqual(rows.filter(r=>r.variant==='rotation').map(counts),[[2,2,1,1],[3,3,3,3]])
  assert.equal(rows.reduce((n,r)=>n+r.paired,0),625)
  assert.deepEqual(rows.flatMap(r=>r.different.map(d=>({variant:r.variant,...d}))),[
    {variant:'rotation',seed:37,profile:'AoC',difficulty:'hard',swapped:0,reverse:1}
  ])
})
