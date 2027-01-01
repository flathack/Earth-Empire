import test from 'node:test'
import assert from 'node:assert/strict'
import {launchEffects} from '../web/launch-effects.js'
import {launchpad} from '../web/launchpad.js'
import {Box3} from 'three'

function meshes(node){
  const list=[]
  node.traverse(part=>{if(part.isMesh)list.push(part)})
  return list
}

test('shuttle and gantry fit the circular site at metre scale',()=>{
  const pad=launchpad(0x4398cc)
  const bounds=new Box3().setFromObject(pad)
  assert.ok(bounds.max.y>14&&bounds.max.y<15)
  assert.ok(bounds.min.y<0)
  const cabin=new Box3().setFromObject(pad.getObjectByName('flight-deck'))
  assert.ok(cabin.min.y>11&&cabin.max.y<12)
  const doors=new Box3().setFromObject(pad.getObjectByName('lift-doors'))
  assert.ok(doors.max.x-doors.min.x>=1&&doors.max.y-doors.min.y>=2.09)
  assert.ok(Math.abs(doors.min.y-.38)<.001)
  let radius=0,triangles=0
  for(const part of meshes(pad)){
    assert.ok(part.castShadow&&part.receiveShadow)
    const p=part.geometry.attributes.position
    triangles+=p.count/3
    for(let i=0;i<p.count;i++){
      assert.ok(Number.isFinite(p.getY(i)))
      radius=Math.max(radius,Math.hypot(p.getX(i),p.getZ(i)))
    }
  }
  assert.ok(radius>4.4&&radius<=4.5)
  assert.ok(triangles<12000&&meshes(pad).length<=9)
})

test('pads share geometry but keep independent transforms and faction paint',()=>{
  const a=launchpad(0x4398cc),b=launchpad(0x4398cc),c=launchpad(0xc54d32)
  a.position.x=5
  assert.equal(b.position.x,0)
  assert.ok(meshes(a).every((part,i)=>part.geometry===meshes(b)[i].geometry))
  assert.ok(meshes(a).some((part,i)=>part.geometry.attributes.color.array.some((v,j)=>
    v!==meshes(c)[i].geometry.attributes.color.array[j])))
})

test('bridge clears before lift-off, exhaust follows the shuttle and seeking restores the pose',()=>{
  const pad=launchpad(0x4398cc),other=launchpad(0x4398cc)
  const effects=launchEffects(pad)
  const craft=pad.getObjectByName('shuttle'),bridge=pad.getObjectByName('boarding-bridge')
  const cloud=pad.children.find(child=>child.isInstancedMesh)
  effects.pose(.4)
  assert.ok(bridge.position.x<-1.3&&cloud.visible)
  assert.equal(craft.position.y,0)
  effects.pose(1.2)
  const height=craft.position.y
  assert.ok(height>5&&cloud.count>0)
  assert.equal(other.getObjectByName('shuttle').position.y,0)
  assert.ok(craft.children.some(child=>child.material.transparent&&child.visible))
  effects.pose(2.5)
  assert.ok(!craft.visible&&!cloud.visible)
  effects.pose(1.2)
  assert.equal(craft.position.y,height)
  effects.pose(0)
  assert.ok(craft.visible&&!cloud.visible&&bridge.position.x===0&&craft.position.y===0)
  effects.dispose()
})
