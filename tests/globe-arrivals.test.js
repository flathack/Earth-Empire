import test from 'node:test'
import assert from 'node:assert/strict'
import {Frustum,Group,Vector3} from 'three'
import {globeArrivals} from '../web/globe-arrivals.js'

const moon={id:1,radius:384}
const flight={passenger:7,to:1,up:[0,0,1],forward:[0,1,0]}
const person={id:7,owner:0,up:new Vector3(.012,0,1).normalize().toArray()}
function setup(){
  const sphere=new Group()
  const arrivals=globeArrivals(sphere,[0x123456])
  function draw(tick,ticks,entities=[],body=moon,eye=new Vector3(0,0,1.1),metres=31){
    const flights=ticks==null?[]:[{...flight,ticks}]
    arrivals.sync({tick,entities,flights,player:{seat:0}},body,tick*100)
    const count=arrivals.update(metres,body.radius,eye,new Frustum())
    arrivals.animate(tick*100)
    return count
  }
  return {sphere,arrivals,draw}
}

test('descent holds above a blocked destination, settles on the confirmed site and departs',()=>{
  const {sphere,draw}=setup()
  assert.equal(draw(0,21),0)
  assert.equal(draw(10,11),1)
  const craft=sphere.getObjectByName('shuttle')
  assert.ok(craft.position.y>10)
  assert.equal(draw(21,0),1)
  assert.equal(craft.position.y,3.5)
  draw(130,0)
  assert.equal(craft.position.y,3.5)
  draw(131,null,[person])
  draw(137,null,[person])
  assert.equal(craft.position.y,0)
  assert.ok(sphere.children[0].position.distanceTo(new Vector3(...person.up))<1e-8)
  assert.equal(sphere.children[0].scale.x,1/moon.radius)
  draw(146,null,[person])
  assert.ok(craft.position.y>0)
  assert.equal(draw(159,null,[person]),0)
  assert.equal(sphere.children.length,0)
})

test('camera switches, horizon, distance, cancellation and another seat cannot fake a landing',()=>{
  const {sphere,draw,arrivals}=setup()
  assert.equal(draw(0,9,[],{id:0,radius:2048}),0)
  assert.equal(draw(1,8,[],moon,new Vector3(0,0,-1.1)),0)
  assert.equal(draw(2,7,[],moon,undefined,130),0)
  assert.equal(draw(3,6),1)
  assert.equal(draw(4,null,[{...person,owner:1}]),0)
  assert.equal(sphere.children.length,0)
  assert.equal(draw(5,4),1)
  assert.equal(draw(6,3,[],{id:2,radius:2048}),0)
  assert.equal(sphere.children.length,0)
  assert.equal(draw(7,2),1)
  arrivals.clear()
  assert.equal(sphere.children.length,0)
})
