import test from 'node:test'
import assert from 'node:assert/strict'
import {assetId,assetIds,assetLevel} from '../web/building-assets.js'

test('external buildings follow foundation, arena and runway revisions',()=>{
  const id=(type,epoch,e={},rules)=>assetId({type,id:4,...e},epoch,rules)
  assert.equal(id('house',3,{housing:1}),'house-s0-v2-continental')
  assert.equal(id('house',3),'house-s0-v2')
  assert.equal(id('town',7,{housing:2}),'town-s1-continental')
  assert.equal(id('town',7),'town-s1')
  assert.equal(id('farm',9,{housing:1}),'farm-s2-continental')
  assert.equal(id('farm',9),'farm-s2')
  assert.equal(id('colosseum',13,{arena:2}),'colosseum-s3-continental')
  assert.equal(id('colosseum',13),'colosseum-s3')
  assert.equal(id('airfield',10,{},{aviation:4}),'airfield-s2-continental')
  assert.equal(id('airfield',10,{},{aviation:3}),'airfield-s2')
  assert.equal(id('airfield',13,{},{aviation:1}),'airfield-s3-legacy')
  assert.equal(id('villager',3),null)
})

test('the small siege workshop follows its own six styles',()=>{
  const styles=Array.from({length:15},(_,i)=>assetId({type:'siege'},i+1))
  assert.deepEqual([...new Set(styles)],[0,1,2,3,4,5].map(n=>`siege-s${n}`))
  assert.equal(assetId({type:'siege',housing:2},7),'siege-s1-continental')
})

test('every building of every epoch resolves to an installable model',()=>{
  const known=new Set(assetIds)
  assert.equal(known.size,assetIds.length)
  const types=['house','farm','town','capital','settlement','granary','barracks','temple','hospital','university','archery','stable','siege','colosseum','dock','navalYard','airfield','wall','gate','tower','babel','ishtar','zeus','alexandria','pharos']
  for(let epoch=1;epoch<=15;epoch++)for(const type of types)for(const housing of [undefined,type==='house'||type==='farm'?1:2])
    for(const [arena,aviation] of [[undefined,1],[undefined,2],[2,4]]){
      const id=assetId({type,id:epoch,housing,arena},epoch,{aviation})
      assert.ok(known.has(id),`${type} in Epoche ${epoch}: ${id}`)
    }
})

test('detail levels switch with hysteresis',()=>{
  assert.equal(assetLevel(10),0)
  assert.equal(assetLevel(19),0)
  assert.equal(assetLevel(20),1)
  assert.equal(assetLevel(17.9,1),0)
  assert.equal(assetLevel(200),3)
  assert.equal(assetLevel(5,0,true),1)
})
