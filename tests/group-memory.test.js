import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {Worker,isMainThread,workerData} from 'node:worker_threads'
import {kernel} from '../web/kernel.js'
import {strategists} from '../web/warriors.js'
import {fieldCare} from '../src/field-care.js'
import {cryStep} from '../src/battle-cry.js'
import {construct,repair} from '../src/construction.js'

// Each case needs a fresh heap, especially the two users of the same crew buffer.
if(isMainThread){
  for(const action of ['heal','cry','build','repair']){
    test(action+' survives the first WASM allocation and reuses the group buffer',async()=>{
      const worker=new Worker(new URL(import.meta.url),{workerData:action})
      const [code]=await once(worker,'exit')
      assert.equal(code,0)
    })
  }
}else{
  const action=workerData
  const before=kernel.memory.buffer.byteLength
  const crew=action==='build'||action==='repair'
  // The input alone must exceed even the entire initial linear memory.
  const count=Math.floor(before/(crew?24:64))+1
  const entities=Array.from({length:count},(_,i)=>crew?
    {hp:65,order:{type:action,elapsed:0}}:
    {id:i+1,type:'soldier',owner:0,x:0,z:0,hp:65,maxHp:65})
  const first=entities[0],last=entities.at(-1)
  if(crew){
    const site={hp:1,maxHp:500,buildTotal:100,buildLeft:100}
    const player={wood:1000}
    const step=()=>action==='build'?construct(site,entities):repair(site,entities,player,{wood:1000})
    step()
    assert.equal(first.order.elapsed,1)
    assert.equal(last.order.elapsed,1)
    assert.equal(site.hp,1)
    step()
    assert.equal(site.hp,site.maxHp)
    assert.equal(last.order,null)
    assert.equal(player.wood,action==='repair'?2:1000)
  }else{
    const game={heroes:5,entities,teams:[0,1]}
    first.unit=strategists[0].id
    first.order={type:action,target:last.id,left:1}
    if(action==='heal'){
      last.hp=20
      assert.equal(fieldCare(game).get(last),20)
      assert.equal(last.hp,45)
      assert.equal(fieldCare(game).get(last),45)
      assert.equal(last.hp,65)
    }else{
      last.owner=1
      const step=()=>cryStep(game,new Map([[last.id,last]]),(_,a,b)=>a!==b)
      step()
      assert.equal(last.shaken,50)
      step()
      assert.equal(last.shaken,49)
      assert.equal(first.shaken,undefined)
    }
    assert.equal(first.order,null)
  }
  assert.ok(kernel.memory.buffer.byteLength>before)
}
