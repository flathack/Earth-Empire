// Export the baseline as described in docs/bench/README.md. Use the same
// Three.js objects for both paths and independent per-module motion states.
import assert from 'node:assert/strict'
import {gait as before} from '../build/gait-before.mjs'
import {gait as after} from '../web/gait.js'
import {person} from '../web/people.js'

const ground=(x,z)=>.16*Math.sin(.4*x)+.07*Math.cos(.8*z)
const fighters=Array.from({length:2048},(_,id)=>{
  const node=person(true,0x4599aa,id%3,'rifle')
  node.position.set(id%32,0,Math.floor(id/32))
  node.position.y=ground(node.position.x,node.position.z)
  node.rotation.y=id*.017
  return {node,e:{id,order:{type:'attack'}},pose:{}}
})
// Exercise transitions and slopes. Equivalent matrices include the boot
// compensation and all children down to the tool and finger controls.
function snapshot(apply,actor,ms,moving){
  const {node,e,pose}=actor
  const phase=apply(node,e,ms,moving,pose,ground)
  node.updateMatrixWorld(true)
  const data=[phase,...Object.values(pose)]
  node.traverse(n=>data.push(...n.matrixWorld.elements))
  return data
}
for(const actor of fighters.slice(0,12)){
  for(const [i,type] of ['idle','move','build','attack'].entries()){
    actor.e.order.type=type
    for(let frame=0;frame<32;frame++){
      const {node}=actor,moving=type==='move',ms=1000*i+frame*28
      if(moving)node.position.z+=.038
      node.position.y=ground(node.position.x,node.position.z)
      const args=[actor,ms,moving]
      assert.deepEqual(snapshot(before,...args),snapshot(after,...args))
    }
  }
}

function run(fn,ms,moving){
  const start=performance.now()
  for(const {node,e,pose} of fighters)fn(node,e,ms,moving,pose,ground)
  return performance.now()-start
}
for(const moving of [false,true]){
  const samples=[[],[]],methods=[before,after]
  for(let i=0;i<240;i++){
    if(moving)for(const {node} of fighters){
      node.position.z+=.031
      node.position.y=ground(node.position.x,node.position.z)
    }
    for(let j=0;j<2;j++){
      const k=(i+j)%2
      const elapsed=run(methods[k],20000+i*20,moving)
      if(i>=40)samples[k].push(elapsed)
    }
  }
  const stats=a=>[.5,.95,.99].map(q=>+a.toSorted((x,y)=>x-y)[Math.ceil(q*a.length)-1].toFixed(3))
  console.log(JSON.stringify({moving,figures:fighters.length,pairs:samples[0].length,before:stats(samples[0]),after:stats(samples[1])}))
}
