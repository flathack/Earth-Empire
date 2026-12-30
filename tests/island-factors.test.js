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
