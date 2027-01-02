import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {hasRuin} from '../web/ruins.js'
import {wreckId} from '../web/wrecks.js'
import {coreIds,pickLevel,plantIds,reach,ruinId,ruinIds,sceneryIds,scenery,wreckIds} from '../web/scenery.js'
import {treeCrown,crownDetail} from '../web/crown.js'
import {treeDetail,treeWood} from '../web/tree-model.js'

test('every ruin of every epoch has an external model',()=>{
  const used=new Set()
  for(const type of ['wall','gate','tower','dock','navalYard','airfield','house','settlement','capital','barracks','archery','stable','siege','town',
    'farm','granary','temple','hospital','university','babel','ishtar','zeus','alexandria','pharos','colosseum']){
    assert.ok(hasRuin(type))
    for(let epoch=1;epoch<=15;epoch++)for(const housing of [undefined,1,2])for(const aviation of [1,3,4]){
      const large=housing===1&&['house','farm'].includes(type)||housing===2&&!['house','farm','wall','gate','tower','dock','navalYard','airfield','babel','ishtar','zeus','alexandria','pharos','colosseum'].includes(type)
      if(housing&&!large)continue
      const id=ruinId(type,{epoch,housing,aviation})
      assert.ok(id,`${type} ${epoch} ${housing}`)
      used.add(id)
    }
    if(type==='colosseum')for(const epoch of [1,6,9,12])used.add(ruinId(type,{epoch,arena:2}))
  }
  assert.deepEqual([...used].sort(),[...ruinIds].sort())
  assert.equal(ruinId('launchpad',{epoch:14}),null)
})

test('every ship leaves its own wreck',()=>{
  const used=new Set()
  for(let level=0;level<=11;level++){
    used.add(wreckId(false,level)).add(wreckId(true,level)).add(wreckId(false,level,true)).add(wreckId(false,level,false,true))
  }
  assert.deepEqual([...used].sort(),[...wreckIds].sort())
  assert.equal(wreckId(true,2,true),'wreck-ferry-2')
  assert.equal(wreckId(false,99,true),'wreck-naval-0')
})

test('ids are unique and nothing loads without the external models',()=>{
  const all=[...sceneryIds,...plantIds]
  assert.equal(new Set(all).size,all.length)
  assert.ok(all.every(id=>/^[A-Za-z0-9-]+$/.test(id)))
  let called=false
  assert.equal(scenery(coreIds[0],()=>{called=true}),undefined)
  assert.equal(called,false)
})

test('levels change at the limits without flicker',()=>{
  const limits=[20,60]
  assert.equal(pickLevel(5,2,limits),0)
  assert.equal(pickLevel(21,0,limits),0)
  assert.equal(pickLevel(21,1,limits),1)
  assert.equal(pickLevel(22,0,limits),1)
  assert.equal(pickLevel(62,1,limits),1)
  assert.equal(pickLevel(62,2,limits),2)
  assert.equal(pickLevel(Infinity,0,limits),2)
  const [near,far]=reach(1)
  assert.ok(near>=20&&far>near*2)
})

test('procedural trees stay in use without the external models',()=>{
  const {canopy,tips}=treeCrown(3,0),node=new T.Group().add(canopy,treeWood(3,tips,0))
  const before=canopy.geometry
  treeDetail(node,5,false)
  assert.notEqual(canopy.geometry,before)
  crownDetail(node,Infinity,false)
  assert.equal(canopy.geometry,before)
})
