import test from 'node:test'
import assert from 'node:assert/strict'
import {createWing,fighter} from '../web/aviation.js'
import {kernel} from '../web/kernel.js'

const timing={endurance:60,repair:5,refuel:10}
function advance(send,n){
  let state
  while(n-->0)state=send({Step:[]})
  return state
}

test('aircraft damage rows include expansion-only threats and exclude ground attacks',()=>{
  for(const expansion of [false,true]){
    const percent=(c,f)=>kernel.damage_percent(c,f,0,false,expansion)
    assert.equal(percent(12,5),125)
    assert.equal(percent(12,20),140)
    assert.equal(percent(12,3),0)
    assert.equal(percent(12,57),expansion?100:0)
    assert.equal(percent(64,5),expansion?100:0)
    assert.equal(percent(41,5),45)
  }
})

for(const profile of ['EE','AoC']){
  test(profile+' training, five consecutive upgrades and jet interception',async()=>{
    const send=await createWing(profile,timing,[430,431])
    const epoch=profile==='EE'?14:15
    assert.equal(send({Open:[epoch+1,[1,2]]}),null)
    const home=[3.123456,4.987654]
    assert.ok(send({Open:[epoch,home]}))
    const train={Order:[0,epoch,false]}
    assert.deepEqual(send(train).stock,[330,331])
    assert.equal(send(train),null)
    assert.equal(advance(send,99).wing.planes.length,0)
    assert.deepEqual(advance(send,1).wing.planes[0].position,home)
    for(let i=1;i<=5;i++){
      const jet=fighter(i)
      assert.equal(send({Order:[0,jet.epoch-1,true]}),null)
      assert.ok(send({Order:[0,jet.epoch,true]}))
      const {wing}=advance(send,jet.upgradeTicks)
      assert.equal(wing.level,i)
      assert.equal(wing.planes[0].hp,jet.hp)
    }
    assert.equal(send(train),null)
    assert.equal(fighter(6),null)
    assert.deepEqual(send({Dispatch:[0,[18,3]]}).stock,[0,1])
    const step={Step:[{position:[4,3],id:7,armor:50,family:5}]}
    const hits=[]
    for(let i=0;i<20;i++){
      for(const shot of send(step).shots)hits.push([i,shot.target,shot.damage])
    }
    // 338 × 125% minus 50 armor = 372.5, ties to even in the shared kernel.
    assert.deepEqual(hits,[[1,7,372],[9,7,372],[17,7,372]])
  })

  test(profile+' a flight diverts to the remaining airfield and waits for repair',async()=>{
    const send=await createWing(profile,timing,[200,200])
    for(const x of [0,4])send({Open:[10,[x,0]]})
    for(let i=0;i<2;i++){
      send({Order:[0,10,false]})
      advance(send,100)
    }
    send({Dispatch:[0,[10,0]]})
    advance(send,5)
    send({Damage:[0,51]})
    const loss=send({Destroy:0})
    assert.equal(loss.wing.planes[1].phase,'Lost')
    assert.equal(send({Dispatch:[0,[1,2]]}),null)
    const landed=advance(send,4).wing.planes[0]
    assert.deepEqual([landed.home,landed.phase,landed.position],[1,'Hangar',[4,0]])
    advance(send,10)
    assert.equal(send({Dispatch:[0,[1,2]]}),null)
    advance(send,1)
    assert.ok(send({Dispatch:[0,[1,2]]}))
  })
}

test('all six models land after a diagonal flight at the fuel limit',async()=>{
  for(let level=0;level<6;level++){
    const send=await createWing('EE',{...timing,endurance:90},[1000,1000])
    const home=[9.42,-27.5]
    send({Open:[14,home]})
    for(let i=0;i<=level;i++){
      assert.ok(send({Order:[0,14,i>0]}))
      advance(send,i?120:100)
    }
    send({Dispatch:[0,[200,300]]})
    const plane=advance(send,95).wing.planes[0]
    assert.equal(plane.phase,'Hangar','level '+level)
    assert.deepEqual(plane.position,home)
  }
})
