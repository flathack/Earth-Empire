import {ferryLabels,ferryQueue} from '../web/ferry-labels.js'
import {frigateLabels,frigateQueue} from '../web/frigate-labels.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {catalogue} from '../web/army.js'
import {buildings} from '../web/construction.js'
import {civic} from '../web/civic.js'
import {specialists} from '../web/faith.js'
import {portrait,portraits,portraitId,hunterLabels,hunterQueue,columns,rows} from '../web/portraits.js'

test('both editions resolve all playable land troops, specialists, buildings and boats to distinct tiles',()=>{
  const keys=new Set([...Object.keys(buildings),...Object.keys(civic),...Object.keys(specialists),
    'villager','boat',...hunterLabels.map(hull=>hull.id),...ferryLabels.map(hull=>hull.id),...frigateLabels.map(hull=>hull.id),...catalogue('EE').byId.keys(),...catalogue('AoC').byId.keys()])
  assert.deepEqual(new Set(portraits),keys)
  assert.equal(portraits.length,keys.size)
  assert.equal(new Set([...keys].map(portrait)).size,keys.size)
  assert.equal(rows,Math.ceil(keys.size/columns))
})
test('promotion, refit and legacy entity IDs follow the selected type',()=>{
  assert.equal(portraitId({type:'soldier'}),'spearman')
  assert.equal(portraitId({type:'soldier',unit:'phalanx'}),'phalanx')
  assert.equal(portraitId({type:'boat',transport:true}),'transport')
  assert.equal(portraitId({type:'boat',transport:false}),'boat')
  assert.equal(portraitId({type:'boat',warRaft:true}),'warRaft')
  assert.match(portrait('warRaft'),/war-raft\.svg/)
  assert.equal(portraitId({type:'capital'}),'capital')
  assert.equal(portrait(portraitId(undefined)),null)
})

test('both tower portraits share the siege strip without reusing the workshop or ram frames',()=>{
  const units=['siege','ram','heavy-ram','siege-tower','heavy-siege-tower']
  for(const [index,id] of units.entries()){
    const entity=id==='siege'?{type:id}:{type:'soldier',unit:id,passengers:[]}
    assert.equal(portrait(portraitId(entity)),"url('/siege-art.svg') "+index*25+"% center / 500% 100% no-repeat")
  }
})

test('each frigate level has a distinct portrait and localized name',()=>{
  assert.equal(frigateLabels.length,11)
  for(const lang of ['de','en']){
    assert.equal(new Set(frigateLabels.map(hull=>hull[lang])).size,11)
    assert.equal(frigateLabels[9][lang],'Warrington')
  }
  for(const [frigateLevel,{id}] of frigateLabels.entries()){
    assert.equal(portraitId({type:'boat',warRaft:true,frigateLevel}),id)
    assert.match(portrait(id),frigateLevel?/frigate-art\.svg/:/war-raft\.svg/)
  }
})

test('queued frigates use the hull at completion without mutating production orders',()=>{
  const queue=['warRaft','boat','frigateRefit','warRaft'].map(kind=>Object.freeze({kind}))
  const art=level=>frigateQueue(queue,level).map(job=>job.unit)
  assert.deepEqual(art(0),['warRaft',undefined,'frigate-1','frigate-1'])
  assert.deepEqual(art(9),['frigate-9',undefined,'frigate-10','frigate-10'])
  assert.equal(frigateQueue(undefined,0),undefined)
  assert.ok(queue.every(job=>!Object.hasOwn(job,'unit')))
})

test('transport names and portraits follow public ferry levels in both languages',()=>{
  assert.equal(ferryLabels.length,6)
  for(const lang of ['de','en']){
    assert.ok(ferryLabels.every(hull=>hull[lang]))
    assert.equal(new Set(ferryLabels.map(hull=>hull[lang])).size,6)
  }
  for(const [ferryLevel,{id}] of ferryLabels.entries()){
    assert.equal(id,ferryLevel?'transport-'+ferryLevel:'transport')
    assert.equal(portraitId({type:'boat',transport:true,ferryLevel}),id)
    assert.equal(portraitId({type:'boat',ferryLevel}),'boat')
    if(ferryLevel)assert.equal(portrait(id),"url('/ferry-art.svg') "+(ferryLevel-1)*25+"% center / 500% 100% no-repeat")
    else assert.match(portrait(id),/portraits\.webp/)
  }
})

test('queued transports and frigates retain separate refit order and cancellation IDs',()=>{
  const queue=['transport','frigateRefit','warRaft','ferryRefit','transport','boat'].map(kind=>Object.freeze({kind}))
  const art=ferryQueue(frigateQueue(queue,2),4)
  assert.deepEqual(art.map(job=>job.unit),['transport-4','frigate-3','frigate-3','transport-5','transport-5',undefined])
  assert.deepEqual(art.map(job=>job.kind),queue.map(job=>job.kind))
  assert.equal(ferryQueue(undefined,0),undefined)
  assert.ok(queue.every(job=>!Object.hasOwn(job,'unit')))
})

test('stable portraits distinguish javelins, carbines and the promoted dragoon',()=>{
  const units=['horseman','spear-cavalry','war-elephant','cataphract','knight',
    'royal-cuirassier','imperial-cuirassier','persian-cavalry','carabineer','dragoon']
  for(const [index,unit] of units.entries()){
    const id=portraitId({type:'soldier',unit})
    assert.equal(portrait(id),"url('/stable-art.svg') "+100*index/9+"% center / 1000% 100% no-repeat")
  }
})

test('submarine portraits track refits while cancellation keeps the original queue',()=>{
  const queue=['hunter','hunterRefit','hunter'].map(kind=>Object.freeze({kind}))
  for(const [hunterLevel,{id}] of hunterLabels.entries()){
    assert.equal(portraitId({type:'boat',hunter:true,hunterLevel}),id)
    assert.match(portrait(id),/hunter-art\.svg/)
    if(hunterLevel<2)assert.deepEqual(hunterQueue(queue,hunterLevel).map(job=>job.unit),
      [id,hunterLabels[hunterLevel+1].id,hunterLabels[hunterLevel+1].id])
  }
  assert.equal(hunterQueue(undefined,0),undefined)
})
