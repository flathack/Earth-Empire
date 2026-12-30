import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'

test('paired island study counts changed winners separately from draws and time limits',()=>{
  const output=execFileSync(process.execPath,['tools/island-rotation-report.mjs'],{encoding:'utf8'})
  const rows=output.trim().split('\n').map(line=>JSON.parse(line))
  const {all,original,extra}=Object.fromEntries(rows.map(row=>[row.name,row]))
  for(const s of [all.before,all.after]){
    assert.equal(s.replays,324)
    assert.equal(s.decidedAll+s.draws+s.limited,324)
  }
  assert.deepEqual([all.after.decidedAll,all.after.draws,all.after.limited],[285,3,36])
  assert.deepEqual([all.after.matched,all.after.paired,all.after.rejections],[92,93,0])
  assert.deepEqual(all.normal,{same:49,toCamp1:27,toCamp2:18,onlyBefore:6,onlyAfter:3,neither:5,medianTickChange:-48.5})
  const wins=row=>[row.before.camp2,row.before.decided,row.after.camp2,row.after.decided]
  assert.deepEqual(wins(original),[28,36,14,33])
  assert.deepEqual(wins(extra),[32,64,32,64])
})
