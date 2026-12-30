import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'

function report(variant){
  const output=execFileSync(process.execPath,['tools/island-factors-report.mjs',variant],{encoding:'utf8'})
  const rows=output.trim().split('\n').map(line=>JSON.parse(line))
  return Object.fromEntries(rows.map(row=>[row.name,row]))
}

test('isolated #218 site-order trial validates all 324 replays and paired shifts',()=>{
  const {all,original,extra}=report('site-order')
  for(const s of [all.before,all.after]){
    assert.equal(s.replays,324)
    assert.equal(s.decidedAll+s.draws+s.limited,324)
  }
  assert.deepEqual([all.after.decidedAll,all.after.draws,all.after.limited],[247,0,77])
  assert.deepEqual([all.after.matched,all.after.paired,all.after.rejections],[82,82,354])
  assert.deepEqual([all.after.sameTick,all.after.bothLimited,all.after.mixed],[82,24,2])
  assert.deepEqual(all.normal,{same:63,toCamp1:9,toCamp2:7,onlyBefore:21,onlyAfter:2,neither:6,medianTickChange:273})
  const wins=row=>[row.before.camp2,row.before.decided,row.after.camp2,row.after.decided]
  assert.deepEqual(wins(original),[28,36,19,25])
  assert.deepEqual(wins(extra),[32,64,26,56])
})

test('isolated #218 pickup-side trial validates all 324 replays and paired shifts',()=>{
  const {all,original,extra}=report('pickup-side')
  for(const s of [all.before,all.after]){
    assert.equal(s.replays,324)
    assert.equal(s.decidedAll+s.draws+s.limited,324)
  }
  assert.deepEqual([all.after.decidedAll,all.after.draws,all.after.limited],[267,0,57])
  assert.deepEqual([all.after.matched,all.after.paired,all.after.rejections],[90,90,123])
  assert.deepEqual([all.after.sameTick,all.after.bothLimited,all.after.mixed],[87,18,0])
  assert.deepEqual(all.normal,{same:60,toCamp1:17,toCamp2:7,onlyBefore:16,onlyAfter:3,neither:5,medianTickChange:-1390.5})
  const wins=row=>[row.before.camp2,row.before.decided,row.after.camp2,row.after.decided]
  assert.deepEqual(wins(original),[28,36,12,34])
  assert.deepEqual(wins(extra),[32,64,33,53])
})

test('waiting-position trial rejects the earlier combined dock and rally change',()=>{
  assert.throws(()=>execFileSync(process.execPath,['tools/island-factors-report.mjs','wait-order',
    'docs/bench/island-bias-218.jsonl','docs/bench/island-pickup-218.jsonl'],{stdio:'pipe'}),
    error=>error.status===1&&error.stderr.toString().includes('ERR_ASSERTION'))
})

for(const [variant,rallies,hashes,originalWins,extraWins,limits,rejections,paired,sameTick,changes] of [
  ['wait-order',216,0,[21,35],[33,51],66,66,86,85,[9,9,17,3,-766]],
  ['barracks-order',0,118,[21,29],[30,63],48,247,92,90,[8,4,8,0,0]],
  ['mine-order',0,10,[25,32],[33,59],63,4,85,85,[5,10,14,5,113]]
]){
  test('#218 '+variant+' isolates one search and accounts for timeouts in 324 replays',()=>{
    const {all,original,extra}=report(variant)
    const s=all.after
    assert.deepEqual([all.changedRallies,all.unchangedHashes],[rallies,hashes])
    assert.deepEqual([s.replays,s.decidedAll,s.limited,s.rejections],[324,324-limits,limits,rejections])
    assert.deepEqual([s.paired,s.matched,s.sameTick,s.mixed],[paired,paired,sameTick,0])
    assert.deepEqual([original.after.camp2,original.after.decided],originalWins)
    assert.deepEqual([extra.after.camp2,extra.after.decided],extraWins)
    const n=all.normal
    assert.deepEqual([n.toCamp1,n.toCamp2,n.onlyBefore,n.onlyAfter,n.medianTickChange],changes)
  })
}
