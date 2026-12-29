import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

test('checked-in island long-duel comparison covers all 54 pairs with economy and decision fields',()=>{
  const rows=readFileSync(new URL('../docs/bench/island-long-duels.jsonl',import.meta.url),'utf8')
    .trim().split('\n').map(line=>JSON.parse(line))
  assert.equal(rows.length,54)
  assert.equal(new Set(rows.map(r=>[r.seed,r.profile,r.difficulty].join('/'))).size,54)
  const baseline=readFileSync(new URL('../docs/bench/island-pairs.jsonl',import.meta.url),'utf8')
    .trim().split('\n').map(line=>JSON.parse(line))
  assert.equal(baseline.length,rows.length)
  let games=0,long=0,longPairs=0,landings=0,unreachable=0
  for(const row of rows){
    let pairLong=false
    for(const mode of ['normal','swapped']){
      const run=row[mode]
      const prior=baseline.find(r=>r.seed===row.seed&&r.profile===row.profile&&r.difficulty===row.difficulty)[mode]
      for(const field of ['hash','winner','camp','tick','rejected'])assert.deepEqual(run[field],prior[field])
      for(const [seat,player] of prior.players.entries()){
        for(const [key,value] of Object.entries(player))assert.deepEqual(run.players[seat][key],value)
      }
      assert.ok(run?.hash)
      assert.deepEqual(run.rejected,{})
      assert.equal(run.players.length,2)
      games++
      if(run.tick>18000){long++;pairLong=true}
      for(const p of run.players){
        for(const key of ['workers','maxWorkers','villagerDeaths','woodAtAge5','woodAfter5',
          'maxIdle','maxIdleAfter5','farms','granaries','workerSamples','workerSamplesAfter5',
          'woodWorkerSamplesAfter5','foodWorkerSamplesAfter5','landingsUnreachable'])assert.ok(key in p,key)
        landings+=p.landings
        unreachable+=p.landingsUnreachable
      }
    }
    if(pairLong)longPairs++
  }
  assert.equal(games,108)
  assert.equal(long,19)
  assert.equal(longPairs,14)
  assert.equal(landings,5694)
  assert.equal(unreachable,19)
  const summary=execFileSync(process.execPath,['tools/island-long.mjs','docs/bench/island-long-duels.jsonl'],
    {cwd:new URL('..',import.meta.url),encoding:'utf8'})
  assert.match(summary,/Paare: 54, Spiele: 108/)
  assert.match(summary,/Über 18\.000 Ticks: 19 Spiele/)
  assert.match(summary,/Holzarbeiteranteil nach Epoche V/)
})
