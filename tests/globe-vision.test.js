import test from 'node:test'
import assert from 'node:assert/strict'
import {exploration} from '../web/globe-vision.js'

test('terrain memory follows the seat and body without retaining entity data',()=>{
  const earth={id:0,radius:2048},moon={id:1,radius:384}
  const a=exploration(),b=exploration()
  const villager={id:1,up:[1,0,0],sight:14,queue:[]}
  const enemy={id:2,up:[0,1,0]},resource={id:3,up:[0,0,1]}
  const frame=a([villager,enemy,resource],earth)
  assert.deepEqual(frame.live,[{up:[1,0,0],sight:14}])
  assert.equal(frame.history.size,1)
  assert.equal(a([villager],earth),frame)
  const walk=a([{...villager,up:[Math.cos(.02),Math.sin(.02),0]}],earth)
  assert.equal(walk.live.length,1)
  assert.equal(walk.history.size,2)
  assert.equal(a([],moon).history.size,0)
  assert.equal(b([],earth).history.size,0)
  const back=a([],earth)
  assert.equal(back.live.length,0)
  assert.equal(back.history.size,2)
  assert.deepEqual([...back.history.values()][0],frame.live[0])
})

test('crossing the longitude seam or a pole does not snap or duplicate a stationary footprint',()=>{
  const observe=exploration(),body={id:1,radius:384}
  for(const z of [-1e-8,1e-8]){
    const up=[0,1,z]
    const {live,history}=observe([{up,sight:24},{up,sight:14}],body)
    assert.deepEqual(live[0].up,up)
    assert.equal(history.size,1)
    assert.equal([...history.values()][0].sight,24)
  }
})

test('reconnect restores centimetre stamps and applies new off-camera sightings without stale units',()=>{
  const earth={id:0,radius:2048},moon={id:1,radius:384}
  const remember=exploration()
  const reset={reset:true,cm:[[204800,0,0,1400]]}
  const start=remember([],earth,reset)
  assert.deepEqual([...start.history.values()],[{up:[1,0,0],sight:14}])
  assert.equal(remember([],earth,reset),start)
  const next=remember([],earth,{reset:false,cm:[[0,204800,0,1800]]})
  assert.notEqual(start,next)
  assert.equal(next.history.size,2)
  assert.deepEqual(next.live,[])
  assert.equal(remember([],moon,{reset:true,cm:[]}).history.size,0)
  assert.equal(remember([],earth,{reset:true,cm:[[204800,0,0,1400]]}).history.size,1)
  assert.equal(remember([],earth,{reset:false,cm:[[204800,0,0,2400]]}).history.size,1)
  assert.equal([...remember([],earth).history.values()][0].sight,24)
})

test('partial trail survives camera changes, sector edges and a larger sight radius',()=>{
  const earth={id:0,radius:2048},moon={id:1,radius:384}
  const remember=exploration()
  const first=remember([],earth,{reset:true,cm:[[6400,0,204700,1400],[-6400,0,204700,1400],[0,0,-204800,2400]]})
  assert.equal(first.history.size,3)
  const origin={x:0,y:0,z:2048}
  assert.equal([...first.history.values(origin,60)].length,2)
  assert.equal(remember([],moon,{reset:true,cm:[]}).history.size,0)
  const next=remember([],earth,{reset:false,cm:[[6400,0,204700,1800],[0,0,204800,1400]]})
  assert.equal(next.history.size,4)
  assert.deepEqual([...next.history.values(origin,60)].map(v=>v.sight).sort(),[14,14,18])
  assert.equal(remember([],moon).history.size,0)
  assert.equal(remember([],earth).history.size,4)
})
