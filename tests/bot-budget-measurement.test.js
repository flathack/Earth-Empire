import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {measure} from '../tools/bench-budget.mjs'

const report=JSON.parse(readFileSync(new URL('../docs/bench/budget-safety.json',import.meta.url),'utf8'))
const start={food:1200,wood:0,stone:0,gold:625,iron:625}
const zeros={orders:0,food:0,wood:0,stone:0,gold:0,iron:0}
const find=(profile,difficulty,attack)=>report.runs.find(r=>r.profile===profile&&r.difficulty===difficulty&&r.attack===attack)

test('budget safety report pairs identical starts and separates safe and raided spending',()=>{
  assert.equal(report.version,1)
  assert.equal(report.limitTicks,2000)
  assert.equal(report.raid.size,6)
  assert.equal(report.runs.length,12)
  for(const profile of ['EE','AoC'])for(const difficulty of ['easy','medium','hard']){
    const safe=find(profile,difficulty,false),attack=find(profile,difficulty,true)
    assert.ok(safe&&attack,`${profile} ${difficulty}`)
    assert.deepEqual(safe.initialStock,start)
    assert.deepEqual(attack.initialStock,start)
    assert.equal(safe.ownInitialHash,attack.ownInitialHash)
    assert.notEqual(safe.initialHash,attack.initialHash)
    assert.deepEqual(safe.openingPurchases,['advance'])
    assert.deepEqual(safe.openingStock,{food:0,wood:0,stone:0,gold:0,iron:0})
    assert.deepEqual(attack.openingPurchases,['train:phalanx','train:phalanx'])
    assert.deepEqual(attack.openingStock,{food:1140,wood:0,stone:0,gold:625,iron:565})
    assert.equal(safe.advanceTick,0)
    assert.equal(attack.advanceTick>safe.advanceTick,true)
    assert.equal(safe.losses.soldiers,0)
    assert.equal(attack.losses.soldiers>0,true)
    assert.equal(attack.losses.villagers,0)
    assert.equal(safe.losses.enemySoldiers,0)
    assert.equal(attack.losses.enemySoldiers,6)
    assert.deepEqual(safe.spending.replacement,zeros)
    assert.equal(attack.spending.replacement.orders,attack.losses.soldiers)
    assert.equal(attack.spending.replacement.food,attack.losses.soldiers*30)
    assert.equal(attack.spending.replacement.iron,attack.losses.soldiers*30)
    assert.equal(attack.spending.replacement.gold,0)
    assert.deepEqual(safe.advanceTicks,[0])
    assert.equal(attack.advanceTicks.length,1)
    assert.equal(safe.townHp,4000)
    assert.equal(attack.townHp,4000)
    for(const row of [safe,attack]){
      assert.equal(row.repetitions,3)
      assert.deepEqual(row.spread,{advanceTick:0,ownSoldierLosses:0,replacementOrders:0})
      assert.equal(row.replayVerified,true)
      assert.equal(row.winner,null)
      assert.equal(row.endTick,report.limitTicks)
    }
  }
})

test('measurement helper reproduces the opening decisions live in both profiles',()=>{
  const sample=measure({repetitions:2,limitTicks:1,verbose:false})
  assert.equal(sample.runs.length,12)
  for(const profile of ['EE','AoC'])for(const difficulty of ['easy','medium','hard']){
    const safe=sample.runs.find(r=>r.profile===profile&&r.difficulty===difficulty&&!r.attack)
    const attack=sample.runs.find(r=>r.profile===profile&&r.difficulty===difficulty&&r.attack)
    assert.deepEqual(safe.openingPurchases,['advance'])
    assert.deepEqual(attack.openingPurchases,['train:phalanx','train:phalanx'])
    assert.equal(safe.replayVerified&&attack.replayVerified,true)
    assert.equal(safe.repetitions,2)
  }
})
