import test from 'node:test'
import assert from 'node:assert/strict'
import {Worker} from 'node:worker_threads'
import {once} from 'node:events'
import {Vector3} from 'three'
import {person,pose,detail,nearQueue,bakeNear} from '../web/people.js'
import {pendingNear,preparedCount,releaseRig} from '../web/rig.js'

const origin=new Vector3()
const mesh=node=>node.getObjectByName('figure')
function schedule(queue,...units){
  assert.ok(queue.begin(52,false))
  for(const unit of units)queue.consider(unit,origin)
  queue.schedule()
}

// Use a separate module cache, WASM instance and real transferable buffers.
test('near worker builds only the closest live variant and preserves rig data',async t=>{
  const url=new URL('../web/near-worker.js',import.meta.url)
  const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(`
    import {parentPort} from 'node:worker_threads'
    globalThis.self={postMessage:(data,buffers)=>parentPort.postMessage(data,buffers)}
    await import(${JSON.stringify(url)})
    parentPort.on('message',data=>self.onmessage({data}))
  `)))
  t.after(()=>worker.terminate())
  const queue=nearQueue(()=>worker)
  const unit=person(true,0x4583dd,2,'rifle')
  const other=person(true,0x851373,1,'bow')
  const same=person(true,0x4583dd,5,'rifle')
  t.after(()=>[unit,other,same].forEach(releaseRig))
  assert.equal(queue.begin(52,true),false)
  assert.equal(queue.begin(57,false),false)
  other.position.x=8
  const medium=mesh(unit).geometry
  const received=once(worker,'message')
  schedule(queue,other,unit)
  assert.equal(queue.begin(52,false),false)
  const [data]=await received
  const reference=bakeNear({soldier:true,team:0x4583dd,face:2,gear:'rifle',unit:'',era:0,heritage:0,textile:0,citizen:false})
  assert.deepEqual(data.index,reference.index)
  assert.deepEqual(data.attributes,reference.attributes)
  assert.deepEqual(data.inverses,reference.inverses)
  assert.ok(data.bakeMs>=0)
  worker.onmessage({data})
  assert.equal(mesh(unit).geometry,medium)
  assert.equal(preparedCount(),1)
  assert.equal(pendingNear(same),null)
  assert.ok(pendingNear(other))
  detail(unit,10)
  detail(same,10)
  assert.equal(preparedCount(),0)
  const near=mesh(unit).geometry
  assert.equal(mesh(same).geometry,near)
  assert.ok(near.index.count>medium.index.count)
  for(const [name,array,size,normalized] of data.attributes){
    const attribute=near.attributes[name]
    assert.equal(attribute.array,array)
    assert.equal(attribute.itemSize,size)
    assert.equal(attribute.normalized,normalized)
  }
  detail(unit,72)
  detail(unit,10)
  assert.equal(mesh(unit).geometry,near)
})

test('tool changes, replacement, zoom and reset discard obsolete work',()=>{
  let terminated=0
  const worker={postMessage(){},terminate(){terminated++}}
  const queue=nearQueue(()=>worker)
  const unit=person(false,0x43718b,3)
  schedule(queue,unit)
  pose(unit,{id:3,resource:'wood',order:{type:'gather'}},500,false)
  worker.onmessage({data:{}})
  assert.ok(pendingNear(unit))
  schedule(queue,unit)
  detail(unit,10)
  const axe=mesh(unit).geometry
  worker.onmessage({data:{}})
  assert.equal(mesh(unit).geometry,axe)
  detail(unit,70)
  pose(unit,{id:3,resource:'iron',order:{type:'gather'}},520,false)
  schedule(queue,unit)
  releaseRig(unit)
  worker.onmessage({data:{}})
  assert.equal(preparedCount(),0)
  const replacement=person(true,0x43718b,3,'bow')
  schedule(queue,replacement)
  queue.reset()
  worker.onmessage({data:{}})
  assert.equal(terminated,1)
  assert.ok(pendingNear(replacement))
  releaseRig(replacement)
})

test('only active, in-range models keep speculative geometry resident',()=>{
  let spec
  const worker={postMessage:s=>{spec=structuredClone(s)},terminate(){}}
  const queue=nearQueue(()=>worker)
  const units=[1,4].map(id=>person(true,0x956734,id,'rifle'))
  units[0].position.x=18
  schedule(queue,units[0])
  assert.equal(spec,undefined)
  schedule(queue,units[1])
  worker.onmessage({data:bakeNear(spec)})
  assert.equal(preparedCount(),1)
  releaseRig(units[1])
  assert.equal(preparedCount(),1)
  releaseRig(units[0])
  assert.equal(preparedCount(),0)
  queue.reset()
})

test('all detail thresholds match the previous camera logic, including lite',()=>{
  const rig=person(true,0x325490,2,'bow')
  const geometry=[]
  for(const distance of [10,38,78]){
    detail(rig,distance)
    geometry.push(mesh(rig).geometry)
  }
  let level=2
  for(const lite of [false,true,false]){
    for(const distance of [7,17.99,18,20.99,21,28,28.01,32,32.01,50,56,56.01,50.01,50,32,28,18,17.99]){
      level=!lite&&distance<(level===0?21:18)?0:
        distance>(lite?(level===2?28:32):level===2?50:56)?2:1
      detail(rig,distance,lite)
      assert.equal(mesh(rig).geometry,geometry[level])
    }
  }
  releaseRig(rig)
})
