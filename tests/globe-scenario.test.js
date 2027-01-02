import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkGlobe,checkRows,freshGlobe,globeStart,place,vector} from '../web/globe-scenario.js'

test('positions survive both poles and the date line',()=>{
  for(const row of [[7,180000000,0],[7,-179999999,12345678],[2,0,90000000],[2,0,-90000000],[5,-73123456,-41000001]]){
    const again=place(row[0],vector(row))
    vector(row).forEach((v,i)=>assert.ok(Math.abs(v-vector(again)[i])<1e-12))
  }
  assert.deepEqual(place(0,[0,1,0]),[0,0,90000000])
})
test('a fresh draft starts at two dry places and matches the server limits',()=>{
  const draft=freshGlobe(12)
  assert.equal(checkGlobe(draft),draft)
  assert.equal(checkRows(draft.radius,draft.seed,draft.rows),0)
  const open=globeStart(draft)
  assert.equal(open.solo,true)
  assert.deepEqual(open.scenario,draft.rows)
  // The longest legal opening message must fit the socket limit.
  const rows=Array.from({length:66},()=>[14,-179999999,-89999999])
  assert.ok(JSON.stringify({v:1,...globeStart({...draft,rows})}).length<4096)
})
test('invalid drafts are refused',()=>{
  const draft=freshGlobe(12)
  for(const bad of [null,[],{...draft,extra:1},{...draft,version:2},{...draft,radius:3000},{...draft,seed:-1},{...draft,epoch:2},
    {...draft,epoch:9,endEpoch:8},{...draft,profile:'EE',endEpoch:15},{...draft,title:'x'.repeat(81)},{...draft,stock:'all'},
    {...draft,rows:draft.rows.slice(0,1)},{...draft,rows:[...draft.rows,[99,0,0]]},{...draft,rows:[...draft.rows,[2,.5,0]]},
    {...draft,rows:[...draft.rows,[2,...draft.rows[0].slice(1)]]}])assert.throws(()=>checkGlobe(bad),RangeError)
})
