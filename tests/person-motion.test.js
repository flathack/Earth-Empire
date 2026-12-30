import test from 'node:test'
import assert from 'node:assert/strict'
import {person,pose,detail} from '../web/people.js'
import {releaseRig} from '../web/rig.js'

test('idle breath, weight and gaze are individual, continuous and repeatable after seeking',()=>{
  const units=[0,3].map(id=>person(false,0x337daa,id))
  const sample=(node,id,ms)=>{
    pose(node,{id},ms,false)
    const body=node.children[2],neck=body.children[2]
    return [body.position.x,body.position.y,body.rotation.x,neck.rotation.y,body.children[0].rotation.x]
  }
  const start=sample(units[0],0,900)
  assert.notDeepEqual(start,sample(units[1],3,900))
  let previous=start
  const low=start.slice(),high=start.slice()
  for(let ms=916;ms<=19000;ms+=16){
    const frame=sample(units[0],0,ms)
    for(const [i,n] of frame.entries()){
      assert.ok(Math.abs(n-previous[i])<.02)
      low[i]=Math.min(low[i],n)
      high[i]=Math.max(high[i],n)
    }
    previous=frame
  }
  for(const [i,min] of [.06,.009,.03,.5,.04].entries())assert.ok(high[i]-low[i]>min)
  detail(units[0],10)
  assert.deepEqual(sample(units[0],0,900),start)
  for(const node of units)releaseRig(node)
})

test('a brief interpolation pause retains the stride while orders immediately override a glance',()=>{
  const node=person(false,0x337daa,0),body=node.children[2],neck=body.children[2]
  const e={id:0,order:{type:'move'}}
  pose(node,e,0,true)
  node.position.z=.05
  pose(node,e,60,true)
  const hip=node.children[1].position.z
  assert.ok(hip>.02&&body.rotation.y>0)
  pose(node,e,100,false)
  assert.equal(node.children[1].position.z,hip)
  pose(node,e,900,false)
  assert.equal(node.children[1].position.z,0)
  assert.ok(Math.abs(neck.rotation.y)>.3)
  for(const type of ['build','repair','attack','gather']){
    pose(node,{id:0,order:{type}},900,false)
    assert.equal(neck.rotation.y,0)
  }
  releaseRig(node)
})
