import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {traffic,reserve} from '../src/traffic.js'
import {kernel} from '../web/kernel.js'

// Frozen at 6969b37. Include the exact sequence of terrain probes so the
// first legal turn cannot hide a change to the order of earlier candidates.
test('land reservations keep moves, attacks and waits across movement revisions',()=>{
  let seed=369
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)
  const digest=createHash('sha256')
  for(let version=1;version<=8;version++)for(let i=0;i<512;i++){
    const x=(random()-.5)*1000,z=(random()-.5)*1000
    const unit={x,z,type:'soldier',hp:30,order:{type:i%2?'move':'attack',waits:i%5,blocked:2}}
    const others=Array.from({length:i%14},(_,j)=>({
      type:['soldier','priest','prophet','villager','boat','tower'][j%6],hp:j===9?0:30,
      x:x+random()*3-1.5,z:z+random()*3-1.5,order:j%2?null:{type:'move'}
    }))
    const grid=traffic([unit,...others],version)
    for(const [j,e] of others.entries()){
      e.x+=random()*.6-.3
      if(j===3)e.hp=0
    }
    unit.x+=.45
    let probes=0
    reserve(grid,unit,x,z,(from,to)=>{
      digest.update(JSON.stringify([from,to]))
      return ++probes>i%4
    })
    digest.update(JSON.stringify(unit))
  }
  assert.equal(digest.digest('hex'),'102a467c4320af15c07cbc8098baac3912487ea994b6ee34cf02203cd6149b20')
})

test('interleaved maps use tick-start cells and current neighbour positions',()=>{
  const mover={type:'villager',hp:1,x:0,z:0,order:{type:'move'}}
  const other={type:'priest',hp:1,x:1.25,z:0}
  const a=traffic([mover,other],8)
  const b=traffic([mover],8)
  mover.x=.36
  other.x=.9
  reserve(a,mover,0,0,()=>true)
  assert.equal(mover.order.blocked,1)
  assert.notEqual(mover.z,0)
  Object.assign(mover,{x:.36,z:0})
  reserve(b,mover,0,0,()=>true)
  assert.equal(mover.z,0)
  assert.equal(mover.order.blocked,1)
})

test('a terrain query can grow WASM memory between two rejected turns',()=>{
  const mover={type:'villager',hp:1,x:0,z:0,order:{type:'move'}}
  const guard={type:'priest',hp:1,x:.9,z:0}
  const grid=traffic([mover,guard],8)
  mover.x=.36
  const tried=[]
  reserve(grid,mover,0,0,(_,point)=>{
    tried.push(point)
    if(tried.length===1)kernel.memory.grow(1)
    return tried.length===3
  })
  assert.equal(tried.length,3)
  assert.ok(Number.isFinite(mover.x)&&Number.isFinite(mover.z))
  assert.deepEqual({x:mover.x,z:mover.z},tried[2])
  assert.notDeepEqual(tried[1],tried[2])
})
