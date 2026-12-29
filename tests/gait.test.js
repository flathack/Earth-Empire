import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {gait} from '../web/gait.js'

// Keep the joint measurements independent of the art builder so a change
// in the solver is visible even if the body and wardrobe change together.
function rig(){
  const root=new Group()
  for(let i=0;i<2;i++){
    const leg=new Group(),shin=new Group(),foot=new Group()
    shin.position.y=-.435
    foot.position.y=-.38
    root.add(leg);leg.add(shin);shin.add(foot)
  }
  root.add(new Group())
  return root
}

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' differs from '+b)
function contacts(node){
  node.updateMatrixWorld()
  return node.children.slice(0,2).map(leg=>{
    const foot=leg.children[0].children[0]
    return [-.085,.185].map(z=>new Vector3(0,-.075,z).applyMatrix4(foot.matrixWorld))
  })
}

test('heel strike, planted sole, toe-off and swing keep a supporting foot on the ground',()=>{
  const node=rig(),e={id:0}
  const phases=new Set()
  let previous
  for(let i=0;i<=200;i++){
    node.position.z=1.36*i/100
    const phase=gait(node,e,8*i,true)
    assert.ok(Number.isFinite(phase))
    const points=contacts(node)
    close(Math.min(...points.flat().map(p=>p.y)),0)
    const [heel,toe]=points[1]
    if(heel.y<1e-8&&toe.y<1e-8)phases.add('sole')
    if(heel.y<1e-8&&toe.y>.01)phases.add('heel')
    if(toe.y<1e-8&&heel.y>.01)phases.add('toe')
    if(Math.min(heel.y,toe.y)>.12)phases.add('swing')
    if(previous)for(let leg=0;leg<2;leg++)for(let end=0;end<2;end++){
      const a=previous[leg][end],b=points[leg][end]
      if(a.y<1e-8&&b.y<1e-8)close(a.distanceTo(b),0)
    }
    previous=points
  }
  assert.deepEqual(phases,new Set(['heel','sole','toe','swing']))
})

test('frame timing does not change the stance at equal travel distances',()=>{
  const a=rig(),b=rig(),e={id:3}
  for(const node of [a,b])gait(node,e,0,true)
  for(let i=1;i<=12;i++){
    a.position.x=.04*i
    gait(a,e,i*16,true)
  }
  b.position.x=.48
  gait(b,e,240,true)
  const first=contacts(a).flat(),second=contacts(b).flat()
  for(const [i,p] of first.entries())close(p.distanceTo(second[i]),0)
})

test('rest, work and combat change weight and stance without sliding or resetting torso pitch',()=>{
  const node=rig(),body=node.children[2]
  body.rotation.x=.21
  const spread={}
  for(const type of ['idle','build','repair','gather','attack']){
    const e={id:2,order:{type}}
    gait(node,e,0,false)
    const start=contacts(node).flat(),offset=body.position.x
    spread[type]=start[0].distanceTo(start[2])
    for(const ms of [125,250,425,980,1500]){
      gait(node,e,ms,false)
      close(body.rotation.x,.21)
      for(const [i,p] of contacts(node).flat().entries()){
        close(p.y,0)
        close(start[i].distanceTo(p),0)
      }
    }
    assert.notEqual(body.position.x,offset)
  }
  assert.ok(spread.idle<spread.build&&spread.build<spread.attack)
  close(spread.build,spread.repair)
  close(spread.build,spread.gather)
})

test('preview rigs move in place and preserve independent phase state',()=>{
  const a=rig(),b=rig(),e={id:1}
  const initial=gait(a,e,0,true)
  assert.notEqual(gait(a,e,200,true),initial)
  close(gait(b,e,200,true),initial)
})
