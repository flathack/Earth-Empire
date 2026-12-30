// Optional local comparison. Only aggregate counts go into project reports.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {warriors,strategists} from '../web/warriors.js'
import {kernel} from '../web/kernel.js'

for(const line of [warriors,strategists])for(const profile of ['EE','AoC']){
  const rows=suffix=>readFileSync(new URL('../local/recherche/'+profile+suffix+'.csv',import.meta.url),'utf8')
    .trim().split(/\r?\n/).slice(1).map(line=>line.split(';'))
  const combat=rows('/Kampf'),objects=rows('-Objekte'),steps=rows('/Typwechsel'),upgrades=rows('-Upgrades')
  let previous,checked=0
  for(const w of line.slice(0,profile==='EE'?12:13)){
    const c=combat.find(r=>+r[0]===w.object)
    assert.ok(c,profile+' combat '+w.id)
    const o=objects.find(r=>r[12]===c[1]&&+r[1]===w.from)
    assert.ok(o,profile+' training '+w.id)
    assert.deepEqual([c[3],c[5],c[6],c[8],c[9],c[10],c[12],c[16],c[18]].map(Number),
      [8,55,5,w.hp,w.attack,w.shock??kernel.warrior_shock(w.from),w.pierce??kernel.warrior_pierce(w.from),w.range,w.interval])
    assert.deepEqual([+o[4],+o[7],+o[8],o[9]/500],[w.price.food,w.price.gold??0,w.price.iron??0,w.ticks])
    if(previous){
      const step=steps.find(r=>r[2]===previous&&r[3]===c[1])
      assert.ok(step,profile+' successor '+w.id)
      const row=upgrades.find(r=>r[2]===step[1])
      assert.ok(row,profile+' upgrade '+w.id)
      assert.deepEqual([+row[1],+row[7],row[9]/500],[w.from,w.upgrade.price.gold,w.upgrade.ticks])
    }
    previous=c[1]
    checked++
  }
  assert.equal(checked,profile==='EE'?12:13)
  console.log(profile,line[0].id,checked,'tiers',checked-1,'successors')
}
