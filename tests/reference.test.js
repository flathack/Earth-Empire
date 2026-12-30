import test from 'node:test'
import assert from 'node:assert/strict'
import {firstDifference,measure,observationTemplate,compareObservations} from '../tools/reference.mjs'

for(const volley of [false,true])test('both profiles reproduce every recorded transition in three fresh simulations, volley '+volley,()=>{
  const results=measure(volley)
  assert.deepEqual(results.map(r=>[r.profile,r.case]),['EE','AoC'].flatMap(p=>
    ['economy','duel','age'].map(id=>[p,id])))
  for(const r of results){
    assert.equal(r.first,null,JSON.stringify(r))
    assert.equal(r.actual.length,3)
    assert.equal(r.spreadMs,0)
    if(r.reference===null)assert.equal(r.referenceDifference,'offen')
    else assert.equal(r.referenceDifference,null)
  }
})

test('the first changed tick survives an early, late or missing delivery',()=>{
  const expected=[[0,550],[74,560],[129,570]]
  assert.deepEqual(firstDifference(expected,[[0,550],[73,560],[129,570]],200),
    {tick:73,want:[550],got:[560]})
  for(const actual of [[[0,550]],[[0,550],[75,560],[129,570]]])
    assert.deepEqual(firstDifference(expected,actual,200),{tick:74,want:[560],got:[550]})
  assert.equal(firstDifference(null,expected,200),'offen')
})

test('external repeats retain provenance and select the earliest difference across all pairs',()=>{
  const results=measure()
  const file=observationTemplate()
  assert.ok(compareObservations(file,results).every(o=>o.first==='offen'&&o.spreadMs===null))
  const entry=file.observations[0]
  Object.assign(entry,{version:'fixture',speed:'normal',resolutionMs:50,source:'synthetic'})
  entry.runs.push({until:200,rows:structuredClone(results[0].actual[0])})
  const [single]=compareObservations(file,results)
  assert.equal(single.first,null)
  assert.equal(single.spreadMs,null)
  entry.runs.push({until:200,rows:[[0,550],[73,560],[129,570],[186,580]]})
  results[0].actual[2][1][0]=72
  const [repeat]=compareObservations(file,results)
  assert.deepEqual(repeat.first,{observation:1,run:3,tick:72,want:[550],got:[560]})
  assert.equal(repeat.spreadMs,200)
  assert.equal(repeat.source,'synthetic')
  assert.equal(results[0].reference,null)
})

test('incomplete or incompatible observations cannot pass as matching measurements',()=>{
  const results=measure()
  const file=observationTemplate()
  Object.assign(file.observations[0],{version:'fixture',speed:'normal',source:'synthetic',resolutionMs:100,
    runs:[{until:200,rows:[[0,550],[74,560]]}]})
  for(const change of [
    f=>f.format++,f=>f.plan.cases[0].orders[0].tick++,f=>f.observations.pop(),
    f=>f.observations.push(f.observations[0]),f=>f.observations[0].version=' ',
    f=>f.observations[0].resolutionMs=101,f=>f.observations[0].runs[0].until--,
    ...[[],[[1,550]],[[0,550],[0,560]],[[0,550],[201,560]],[[0,550],[8,550]],
      [[0,null]],[[0,550,1]]].map(rows=>f=>f.observations[0].runs[0].rows=rows)
  ]){
    const copy=structuredClone(file)
    change(copy)
    assert.throws(()=>compareObservations(copy,results),/observation|provenance/)
  }
})
