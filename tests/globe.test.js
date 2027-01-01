import test from 'node:test'
import assert from 'node:assert/strict'
import {kernel as k,floatView} from '../web/kernel.js'

function read(ptr){
  assert.ok(ptr)
  return Array.from(floatView(ptr,7))
}

test('a surface march keeps heading over both poles and returns after one lap',()=>{
  const radius=2048
  let pose=[1,0,0,0,1,0]
  for(const [x,y] of [[0,1],[-1,0],[0,-1],[1,0]]){
    pose=read(k.globe_step(0,radius,...pose,0,Math.PI*radius/2)).slice(0,6)
    assert.ok(Math.hypot(pose[0]-x,pose[1]-y,pose[2])<1e-12)
  }
  assert.ok(Math.hypot(pose[3],pose[4]-1,pose[5])<1e-12)
})

test('shortest ground route crosses the seam but cannot enter a different body',()=>{
  const step=metres=>read(k.globe_step(1,1024,-1,0,0,0,0,1,0,metres))
  const a=step(-2).slice(0,6),b=step(3).slice(0,3)
  const approach=(id,metres)=>k.globe_approach(1,1024,...a,id,...b,metres)
  assert.ok(Math.abs(read(approach(1,2))[6]-3)<1e-10)
  assert.equal(read(approach(1,10))[6],0)
  assert.equal(approach(2,100),0)
  assert.equal(approach(1,-1),0)
  assert.equal(approach(1,Infinity),0)
  assert.equal(k.globe_step(1,0,...a,0,5),0)
  assert.equal(k.globe_step(1,1024,...a,NaN,5),0)
})

test('surface height and land walks reject invalid rays, underwater starts and bad budgets',()=>{
  const shape=[0,2048,42]
  assert.ok(Number.isNaN(k.globe_height(...shape,0,0,0)))
  assert.ok(Number.isNaN(k.globe_height(...shape,1,NaN,0)))
  const rays=Array.from({length:64},(_,i)=>[Math.cos(i/10),Math.sin(i/10),0])
  const land=rays.find(p=>k.globe_height(...shape,...p)>3)
  const sea=rays.find(p=>k.globe_height(...shape,...p)<0)
  assert.ok(land&&sea)
  const walk=(up,budget)=>k.globe_walk(...shape,...up,0,0,1,budget)
  assert.equal(walk(sea,1),0)
  assert.equal(walk(land,-1),0)
  assert.equal(walk(land,NaN),0)
  const ptr=walk(land,1)
  assert.ok(ptr)
  const travel=floatView(ptr,8)
  assert.equal(travel[6],1)
  assert.equal(travel[7],0)
})
