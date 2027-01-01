import test from 'node:test'
import assert from 'node:assert/strict'
import {createDeltaEncoder,isStaticResource} from '../src/state-delta.js'
import {createStateReconstructor} from '../web/state-stream.js'

function sortById(entities){
  return [...entities].sort((a,b)=>a.id-b.id)
}

test('static resource delta roundtrips baseline, unchanged ticks, damage, depletion, fog memory and reset',()=>{
  const enc=createDeltaEncoder()
  const dec=createStateReconstructor()

  const tick0={
    tick:0,
    players:[{wood:100},null],
    entities:[
      {id:1,type:'villager',owner:0,x:1,z:2,hp:50,maxHp:50},
      {id:2,type:'deer',owner:-1,x:5,z:5,hp:12,maxHp:12},
      {id:10,type:'tree',owner:-1,x:10,z:10,hp:200,maxHp:200},
      {id:11,type:'gold',owner:-1,x:20,z:20,hp:500,maxHp:500},
      {id:12,type:'stone',owner:-1,x:30,z:30,hp:300,maxHp:300,remembered:true},
    ]
  }
  assert.equal(isStaticResource(tick0.entities[0]),false)
  assert.equal(isStaticResource(tick0.entities[1]),false)
  assert.equal(isStaticResource(tick0.entities[2]),true)

  // Initial tick sends full snapshot (no staticDelta).
  const wire0=enc.encode(tick0)
  assert.equal(wire0.staticDelta,undefined)
  assert.equal(wire0.entities.length,5)
  const out0=dec({type:'state',game:structuredClone(wire0)}).game
  assert.deepEqual(sortById(out0.entities),sortById(tick0.entities))
  assert.equal(out0.staticCount,3)
  const v0=out0.staticVersion

  // Unchanged resources: wire packet sends only dynamic entities + empty delta.
  const tick1={
    ...tick0,tick:1,
    entities:[
      {id:1,type:'villager',owner:0,x:1.4,z:2,hp:50,maxHp:50},
      {id:2,type:'deer',owner:-1,x:5.3,z:5,hp:12,maxHp:12},
      ...tick0.entities.slice(2)
    ]
  }
  const wire1=enc.encode(tick1)
  assert.equal(wire1.entities.length,2)
  assert.deepEqual(wire1.staticDelta,{added:[],updated:[],removed:[]})
  const out1=dec({type:'state',game:structuredClone(wire1)}).game
  assert.deepEqual(sortById(out1.entities),sortById(tick1.entities))
  assert.equal(out1.staticVersion,v0)
  assert.equal(out1.staticCount,3)

  // Harvest damage, depletion removal, fog live reveal and newly scouted iron deposit.
  const tick2={
    ...tick0,tick:2,
    entities:[
      {id:1,type:'villager',owner:0,x:1.4,z:2,hp:50,maxHp:50},
      {id:10,type:'tree',owner:-1,x:10,z:10,hp:180,maxHp:200},
      {id:12,type:'stone',owner:-1,x:30,z:30,hp:300,maxHp:300},
      {id:13,type:'iron',owner:-1,x:40,z:40,hp:800,maxHp:800},
    ]
  }
  const wire2=enc.encode(tick2)
  assert.equal(wire2.entities.length,1)
  assert.deepEqual(wire2.staticDelta.removed,[11])
  assert.deepEqual(wire2.staticDelta.updated.map(e=>e.id),[10,12])
  assert.deepEqual(wire2.staticDelta.added.map(e=>e.id),[13])
  const out2=dec({type:'state',game:structuredClone(wire2)}).game
  assert.deepEqual(sortById(out2.entities),sortById(tick2.entities))
  assert.equal(out2.staticVersion,v0+1)
  assert.equal(out2.staticCount,3)

  // Reset forces a full baseline snapshot again.
  enc.reset()
  const wire3=enc.encode(tick2)
  assert.equal(wire3.staticDelta,undefined)
  assert.equal(wire3.entities.length,4)
  const out3=dec({type:'state',game:structuredClone(wire3)}).game
  assert.deepEqual(sortById(out3.entities),sortById(tick2.entities))

  // Receiving a delta without a prior baseline must fail cleanly.
  const fresh=createStateReconstructor()
  assert.throws(()=>fresh({type:'state',game:{tick:1,entities:[],staticDelta:{added:[],updated:[],removed:[]}}}),/Missing static resource baseline/)
})
