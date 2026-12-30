import test from 'node:test'
import assert from 'node:assert/strict'
import {armyLevel,deployment,knownTarget,selectTarget} from '../src/deployment.js'

test('all contact IDs map to the expected Rust priority and preserve ties',()=>{
  const leader={x:0,z:0}
  const ranks=[
    ['soldier','priest','prophet'],['villager'],
    ['barracks','stable','archery','siege','temple','boat'],
    ['house','town','capital','hospital','dock'],
    ['settlement','granary','university'],['farm','wall']
  ]
  assert.equal(selectTarget(leader,[]),undefined)
  for(const [rank,types] of ranks.entries())for(const type of types){
    const first={type,x:0,z:6}
    assert.equal(knownTarget(first),type!=='wall')
    for(const [other,peers] of ranks.entries())for(const kind of peers){
      const second={type:kind,x:0,z:6}
      assert.equal(selectTarget(leader,[first,second]),other<rank?second:first)
      second.z=2
      assert.equal(selectTarget(leader,[first,second]),other<=rank?second:first)
    }
  }
})

test('large detachments split in stable order without leaking the previous WASM buffer',()=>{
  const town={x:0,z:0}
  const army=Array.from({length:4096},(_,id)=>({id,x:id%8,z:0}))
  const local={type:'soldier',x:17,z:0},remote={type:'villager',x:17.01,z:0}
  const {mission,main,field,home,away}=deployment(armyLevel('hard'),10,town,army,[remote,local])
  assert.equal(mission,'split')
  assert.deepEqual(main,[army[0],army[8]])
  assert.deepEqual(home,[local])
  assert.deepEqual(away,[remote])
  assert.deepEqual([...main,...field],army.slice().sort((a,b)=>a.x-b.x))
  assert.equal(selectTarget(field[0],away),remote)
  assert.equal(selectTarget(main[0],home),local)
  const solo=deployment(armyLevel('easy'),900,town,[army[4]],[])
  assert.deepEqual(solo.main,[army[4]])
  assert.deepEqual(solo.field,[])
})
