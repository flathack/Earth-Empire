import test from 'node:test'
import assert from 'node:assert/strict'
import {mountains,mountainShape,profile} from '../web/globe-mountains.js'
import {chartOf,chartPoint} from '../web/globe-land.js'

const list=[1,7,42].flatMap(seed=>mountains(0,2048,seed))

test('globe mountains end at the foot that the rules close',()=>{
  assert(new Set(list.map(peak=>peak.shape)).size===3)
  for(const peak of list){
    const {height}=profile(peak)
    let top=0
    for(let i=0;i<64;i++){
      const a=i*Math.PI/32
      assert(Math.abs(height(peak.foot*Math.cos(a),peak.foot*Math.sin(a)))<.5)
      for(let d=0;d<peak.foot;d+=2)top=Math.max(top,height(d*Math.cos(a),d*Math.sin(a)))
    }
    assert(top>peak.rise*.5&&top<peak.rise*1.35,`${peak.shape}: ${top} of ${peak.rise}`)
  }
})

test('a waterfall lands inside the closed foot of its table mountain',()=>{
  for(const peak of list.filter(peak=>peak.shape===2)){
    const {edge,pool,fall}=profile(peak)
    assert(edge(fall)<Math.hypot(...pool))
    assert(Math.hypot(...pool)+6<peak.foot*1.15)
  }
})

test('mountain meshes are finite, closed downwards and repeatable',()=>{
  for(const peak of list.slice(0,6)){
    const {position,normal}=mountainShape(peak,2048,42).attributes
    assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
    assert(normal.getY(0)>0)
    assert.deepEqual(position.array,mountainShape(peak,2048,42).attributes.position.array)
  }
})

test('cube charts return every direction on a planet',()=>{
  for(let i=0;i<400;i++){
    const y=1-2*(i+.5)/400,a=i*2.39996,r=Math.sqrt(1-y*y),up=[r*Math.cos(a),y,r*Math.sin(a)]
    const {face,x,z}=chartOf(up),back=chartPoint(face,x,z)
    assert(Math.abs(x)<=Math.PI/4+1e-9&&Math.abs(z)<=Math.PI/4+1e-9)
    up.forEach((v,k)=>assert(Math.abs(v-back[k])<1e-12))
  }
})
