import test from 'node:test'
import assert from 'node:assert/strict'
import {runWing} from '../web/wing.js'
import {kernel} from '../web/kernel.js'

const home=[.345678912345678,3.456789012345678],alternate=[-.5,3]
const sync=bases=>({type:'sync',bases})
const step={type:'step',contacts:[]}
const order={type:'order',base:0,upgrade:false,stock:[135,187],epoch:10}
function advance(wing,ticks){
  while(ticks--)wing=runWing(wing,wing.expansion,step).wing
  return wing
}

for(const expansion of [false,true])test('stateless wing round trip, interception and diversion '+(expansion?'AoC':'EE'),()=>{
  for(const revision of [1,2,3,4])assert.equal(kernel.airfield_available(revision,10,expansion),1)
  assert.equal(kernel.airfield_available(5,10,expansion),0)
  const run=(wing,command)=>runWing(wing,expansion,command)
  const start=run(null,sync([home])).wing
  const paid=run(start,order)
  assert.deepEqual(paid.stock,[35,87])
  assert.equal(start.bases[0].job,null)
  assert.equal(run(paid.wing,order),null)
  assert.equal(run(paid.wing,sync([[1,1]])),null)
  const ready=advance(paid.wing,100)
  assert.deepEqual(ready.planes[0].position,home)
  const queued=run(ready,{type:'dispatch',id:0,point:[4,7]}).wing
  assert.equal(run(queued,{type:'recall',id:0}).wing.planes[0].phase,'Hangar')
  const flying=advance(queued,1)
  const contacts=[{position:home,id:2,family:5,armor:0}]
  const fired=run(flying,{type:'step',contacts})
  assert.deepEqual(fired.shots,[{plane:0,target:2,damage:21}])
  const hit=run(fired.wing,{type:'damage',id:0,amount:80}).wing
  assert.equal(hit.planes[0].hp,345)
  const diverted=run(hit,sync([null,alternate])).wing
  assert.equal(diverted.planes[0].home,null)
  assert.equal(run(diverted,sync([home,alternate])),null)
  assert.equal(run(diverted,sync([null])),null)
  const restored=run(JSON.parse(JSON.stringify(diverted)),{type:'check'}).wing
  const landed=advance(restored,10)
  assert.deepEqual(landed,advance(diverted,10))
  assert.equal(landed.planes[0].home,1)
  assert.equal(landed.planes[0].phase,'Hangar')
  assert.deepEqual(landed.planes[0].position,alternate)
  const upgrade=run(landed,{...order,base:1,upgrade:true,epoch:11})
  assert.deepEqual(upgrade.stock,[75,127])
  assert.equal(advance(upgrade.wing,120).level,1)
})

test('malformed saves never reach the step loop or poison later commands',()=>{
  const run=(wing,command)=>runWing(wing,false,command)
  const wing=advance(run(run(null,sync([home])).wing,order).wing,100)
  for(const mutate of [
    w=>w.level=6,w=>w.expansion=true,w=>w.tick=-1,w=>w.timing.refuel=99,
    w=>w.bases[0].alive=false,w=>delete w.bases[0].job,
    w=>w.planes[0].home=1,w=>w.planes[0].phase='Lost',
    w=>w.planes[0].phase={Queued:101},w=>w.planes[0].hp=426,
    w=>w.planes[0].fuel=241,w=>w.planes[0].cooldown=1,
    w=>w.planes[0].position=[0,0],w=>w.planes[0].destination=[1e300,0],
    w=>w.planes=Array(16).fill(w.planes[0]),w=>w.extra=true
  ]){
    const invalid=structuredClone(wing)
    mutate(invalid)
    assert.equal(run(invalid,{type:'check'}),null,String(mutate))
    assert.equal(run(invalid,step),null,String(mutate))
  }
  assert.equal(run(null,step),null)
  assert.equal(run(Object.values(wing),step),null)
  assert.equal(run(wing,sync([NaN])),null)
  assert.equal(run(wing,sync(Array(1))),null)
  assert.equal(run(wing,{type:'dispatch',id:0,point:[NaN,0]}),null)
  assert.deepEqual(run(wing,{type:'check'}).wing,wing)
})

test('compact snapshots reject ambiguous fighter IDs and preserve the last valid serial',()=>{
  const run=(wing,command)=>runWing(wing,false,command)
  const empty=run(null,{type:'start'}).wing
  const base=run(empty,sync([home])).wing
  const one=advance(run(base,order).wing,100)
  const two=advance(run(one,order).wing,100)
  for(const mutate of [
    w=>w.next_id=1,w=>delete w.next_id,w=>delete w.planes[0].id,
    w=>w.planes[0].id=1,w=>w.planes.reverse(),w=>w.planes[1].id=2
  ]){
    const bad=structuredClone(two)
    mutate(bad)
    assert.equal(run(bad,step),null)
  }
  const last=run({...base,next_id:2**32-2},order).wing
  const full=advance(last,100)
  assert.equal(full.planes[0].id,2**32-2)
  assert.equal(run(full,order),null)
  assert.equal(run(full,{type:'dispatch',id:0,point:home}),null)
})
