import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {counters} from '../tools/epoch-counters.mjs'

for(const profile of ['EE','AoC']){
  test(profile+' land counters cover each available epoch and distinguish unarmed towers',()=>{
    const rows=counters(profile)
    const keys=new Set(),attacks=new Map()
    for(const {epoch,attacker,target,neutral,hit} of rows){
      const key=[epoch,attacker,target].join('/')
      assert.ok(!keys.has(key),key)
      keys.add(key)
      assert.ok(Number.isInteger(hit)&&hit>=0&&Number.isInteger(neutral)&&neutral>=0,key)
      assert.equal(hit>0,neutral>0,key)
      const group=epoch+'/'+attacker
      attacks.set(group,(attacks.get(group)??0)+Number(hit>0))
      if(attacker==='stinger')assert.equal(hit,target.startsWith('fighter-')?55:0,key)
      if(attacker==='sampson')assert.equal(hit,target==='town'?60:0,key)
    }
    assert.deepEqual([...attacks].filter(([,n])=>!n).map(([id])=>id),
      ['4/siege-tower','5/siege-tower','6/siege-tower','6/heavy-siege-tower'])
    assert.deepEqual([new Set(rows.map(r=>r.epoch)).size,new Set(rows.map(r=>r.attacker)).size,
      rows.length,rows.filter(r=>r.hit>0).length,rows.filter(r=>r.neutral>100).length],
      profile==='EE'?[14,72,5169,4523,1078]:[15,73,5928,5123,1169])
    const check=(epoch,a,b,expected)=>{
      const row=rows.find(r=>r.epoch===epoch&&r.attacker===a&&r.target===b)
      assert.deepEqual(row&&[row.neutral,row.hit],expected)
    }
    check(3,'spearman','horseman',[210,32])
    check(3,'horseman','bowman',[150,26])
    check(3,'bowman','spearman',[150,14])
    check(4,'ram','town',[100,125])
    check(10,'at-57','town',[40,14])
    check(15,'watchman','guardian',profile==='AoC'?[90,76]:undefined)
  })
}

test('counter report filters by epoch and attacker',()=>{
  const text=execFileSync(process.execPath,['tools/epoch-counters.mjs','EE','3','spearman'],{encoding:'utf8'})
  const [header,...rows]=text.trim().split('\n')
  assert.equal(header,'epoch;attacker;target;family;neutral;hit')
  assert.ok(rows.every(row=>row.startsWith('3;spearman;')))
  assert.ok(rows.includes('3;spearman;horseman;15;210;32'))
  assert.throws(()=>counters('unknown'),RangeError)
})
