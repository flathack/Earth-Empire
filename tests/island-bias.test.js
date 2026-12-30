import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {campOf,campOrientation,median,summarizeTriples} from '../tools/island-bias-lib.mjs'

test('camp orientation and helper math classify inward, flank and outward sectors',()=>{
  assert.equal(campOf(0,'normal'),0)
  assert.equal(campOf(1,'swapped'),0)
  assert.equal(campOf(null,'swapped'),null)
  assert.equal(median([10,30,20]),20)
  assert.equal(median([10,40,20,30]),25)
  const town={x:-42.2,z:0}
  assert.equal(campOrientation(town,{x:-37.2,z:0},[{x:-48.2,z:0}]).sector,'inward')
  assert.equal(campOrientation(town,{x:-47.2,z:0},[{x:-36.2,z:0}]).sector,'outward')
  assert.equal(campOrientation(town,{x:-42.2,z:-5},[{x:-42.2,z:6}]).sector,'flank')
})

test('recorded #218 small-island bias study separates seat, order and starter rotation across 18 seeds',()=>{
  const raw=readFileSync(new URL('../docs/bench/island-bias-218.jsonl',import.meta.url),'utf8').trim()
  const rows=raw.split('\n').map(line=>JSON.parse(line))
  assert.equal(rows.length,108)
  const seeds=new Set(rows.map(r=>r.seed))
  assert.equal(seeds.size,18)
  const all=summarizeTriples(rows)
  const original=summarizeTriples(rows.filter(r=>r.group==='original'))
  const extra=summarizeTriples(rows.filter(r=>r.group==='extra'))

  // Check recorded replay outcomes without rerunning the matches.
  assert.equal(all.replayChecked,324)
  assert.equal(original.pairs,36)
  assert.equal(extra.pairs,72)
  assert.equal(original.rejectedTotal,0)
  assert.equal(all.rejectedTotal,19)

  assert.equal(all.swappedReverseBothLimited,11)
  assert.equal(all.swappedReverseBothDrawn,0)
  assert.equal(all.swappedReverseMixed,0)
  assert.equal(all.swappedReverseDecided,97)
  assert.equal(all.swappedMatchesReverseCamp,97)
  assert.equal(all.swappedMatchesReverseTick,95)
  assert.equal(original.swappedMatchesReverseTick,31)
  assert.equal(extra.swappedMatchesReverseTick,64)

  // Seat-2 skew vanishes on the 12 independent seeds (32/64 = 50.0% normal).
  assert.equal(original.decidedNormal,36)
  assert.equal(original.normalSeat1,28)
  assert.equal(extra.decidedNormal,64)
  assert.equal(extra.normalSeat1,32)
  assert.equal(extra.decidedSwapped,65)
  assert.equal(extra.swappedSeat1,35)

  // Every single seed pairs one flank camp against one inward or outward camp.
  for(const row of rows){
    const sectors=row.geometry.camps.map(c=>c.orientation.sector)
    assert.ok(sectors.includes('flank'),'expected one flank camp on seed '+row.seed)
    assert.ok(sectors.includes('inward')||sectors.includes('outward'),'expected non-flank opponent on seed '+row.seed)
    assert.deepEqual(row.geometry.camps.map(c=>c.expedition.attempt),[0,0])
  }

  // Starter orientation dominates win rate across normal + swapped decided games.
  const combined={inward:{w:0,g:0},flank:{w:0,g:0},outward:{w:0,g:0}}
  for(const row of rows){
    for(const mode of ['normal','swapped']){
      const m=row[mode]
      if(m.camp===null)continue
      for(const camp of [0,1]){
        const sector=row.geometry.camps[camp].orientation.sector
        combined[sector].g++
        if(m.camp===camp)combined[sector].w++
      }
    }
  }
  assert.deepEqual(combined,{
    inward:{w:33,g:56},
    flank:{w:58,g:197},
    outward:{w:106,g:141},
  })
})

test('draws and time limits do not count as paired victories or matching victory ticks',()=>{
  const result=winner=>({winner,camp:campOf(winner,'swapped'),tick:100})
  const normal=result(null)
  const stats=summarizeTriples([
    {normal,swapped:result(-1),reverse:result(-1)},
    {normal,swapped:result(null),reverse:result(null)},
    {normal,swapped:result(-1),reverse:result(null)},
    {normal,swapped:result(0),reverse:result(-1)},
  ])
  assert.equal(stats.swappedReverseBothDrawn,1)
  assert.equal(stats.swappedReverseBothLimited,1)
  assert.equal(stats.swappedReverseMixed,2)
  assert.equal(stats.decidedSwapped,1)
  assert.equal(stats.swappedReverseDecided,0)
  assert.equal(stats.swappedMatchesReverseCamp,0)
  assert.equal(stats.swappedMatchesReverseTick,0)
})
