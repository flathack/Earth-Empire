import test from 'node:test'
import assert from 'node:assert/strict'
import {firstDifference,measure} from '../tools/reference.mjs'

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
