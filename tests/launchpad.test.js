import test from 'node:test'
import assert from 'node:assert/strict'
import {launchpad} from '../web/launchpad.js'
import {Box3} from 'three'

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
  for(const part of pad.children){
    assert.ok(part.castShadow&&part.receiveShadow)
    const p=part.geometry.attributes.position
    triangles+=p.count/3
    for(let i=0;i<p.count;i++){
      assert.ok(Number.isFinite(p.getY(i)))
      radius=Math.max(radius,Math.hypot(p.getX(i),p.getZ(i)))
    }
  }
  assert.ok(radius>4.4&&radius<=4.5)
  assert.ok(triangles<12000&&pad.children.length<=6)
})

test('pads share geometry but keep independent transforms and faction paint',()=>{
  const a=launchpad(0x4398cc),b=launchpad(0x4398cc),c=launchpad(0xc54d32)
  a.position.x=5
  assert.equal(b.position.x,0)
  assert.ok(a.children.every((part,i)=>part.geometry===b.children[i].geometry))
  assert.ok(a.children.some((part,i)=>part.geometry.attributes.color.array.some((v,j)=>
    v!==c.children[i].geometry.attributes.color.array[j])))
})
