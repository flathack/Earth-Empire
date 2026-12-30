import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3,PlaneGeometry} from 'three'
import {gait} from '../web/gait.js'
import {gridHeight} from '../web/mount-ground.js'
import {terrainHeight} from '../web/terrain-rules.js'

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

test('scaled walkers plant heel and toe on tilted ground without stance drift',()=>{
  const ground=(x,z)=>3.42+.206*x-.254*z
  for(const yaw of [0,.82,Math.PI,4.74])for(const scale of [.94,1,1.06]){
    const node=rig()
    node.scale.setScalar(scale)
    node.rotation.y=yaw
    let previous
    for(let i=0;i<=120;i++){
      const d=1.36*scale*i/100
      const x=-6+d*Math.sin(yaw),z=5+d*Math.cos(yaw)
      node.position.set(x,ground(x,z)+.034,z)
      gait(node,{id:0},i*8,true,null,ground)
      const points=contacts(node).flat()
      const clearance=points.map(p=>p.y-ground(p.x,p.z))
      close(Math.min(...clearance),0)
      for(const [j,gap] of clearance.entries()){
        if(gap<1e-8&&previous?.clearance[j]<1e-8)
          close(points[j].distanceTo(previous.points[j]),0)
      }
      previous={points,clearance}
    }
  }
})

test('cross slope aligns both sole edges in every stance without moving the root',()=>{
  const ground=(x,z)=>.16*x+.22*z
  const node=rig()
  node.scale.setScalar(.96)
  node.position.set(1,ground(1,-2)-.026,-2)
  const origin=node.position.clone()
  for(const yaw of [0,1.1,Math.PI,4.2]){
    node.rotation.y=yaw
    for(const type of ['idle','build','gather','attack']){
      for(const ms of [0,300,2800]){
        gait(node,{id:2,order:{type}},ms,false,null,ground)
        node.updateMatrixWorld()
        close(node.position.distanceTo(origin),0)
        for(const leg of node.children.slice(0,2)){
          const shoe=leg.children[0].children[0]
          for(const x of [-.05,.05])for(const z of [-.085,.185]){
            const p=new Vector3(x,-.075,z).applyMatrix4(shoe.matrixWorld)
            close(p.y,ground(p.x,p.z))
          }
        }
      }
    }
  }
})

test('stationary feet reuse samples until the stance, root or terrain changes',()=>{
  const node=rig()
  let reads=0
  const ground=(x,z)=>{reads++;return .18*z}
  for(let i=0;i<100;i++)gait(node,{id:3},i*16,false,null,ground)
  assert.equal(reads,8)
  gait(node,{id:3,order:{type:'build'}},1800,false,null,ground)
  assert.equal(reads,16)
  node.rotation.y=Math.PI
  gait(node,{id:3,order:{type:'build'}},1900,false,null,ground)
  assert.equal(reads,24)
  gait(node,{id:3},2000,false,null,()=>.14)
  for(const p of contacts(node).flat())close(p.y,.14)
  gait(node,{id:3},2100,false)
  for(const p of contacts(node).flat())close(p.y,0)
})

test('support follows rendered triangles across a highland map with a separate root height',()=>{
  const settings={mapType:'generated',terrainKind:2,mapPlayers:2,mapSize:6,seed:42}
  const n=32,mesh=new PlaneGeometry(1,1,n,n),p=mesh.attributes.position
  // Central 48 m patch from the same 1.5 m grid used on Kolossal.
  for(let i=0;i<p.count;i++){
    const x=(i%(n+1)-16)*1.5,z=(Math.floor(i/(n+1))-16)*1.5
    p.setXYZ(i,x,terrainHeight(settings,x,z),z)
  }
  const ground=gridHeight(p,n),sample=new Vector3()
  for(const yaw of [0,.82,1.3,Math.PI,4.74]){
    const node=rig()
    node.rotation.y=yaw
    for(let i=0;i<=300;i++){
      const d=1.36*(i-150)/10,x=d*Math.sin(yaw),z=d*Math.cos(yaw)
      node.position.set(x,terrainHeight(settings,x,z),z)
      gait(node,{id:2},i*16,true,null,ground)
      node.updateMatrixWorld()
      let gap=Infinity
      for(const leg of node.children.slice(0,2)){
        const boot=leg.children[0].children[0]
        for(const v of [-.085,0,.185])for(const u of [-.05,0,.05]){
          sample.set(u,-.075,v).applyMatrix4(boot.matrixWorld)
          gap=Math.min(gap,sample.y-ground(sample.x,sample.z))
        }
      }
      assert.ok(Math.abs(gap)<.002,'contact gap in metres '+gap)
    }
  }
  mesh.dispose()
})

test('each boot and torso synchronize one final orientation per gait sample',()=>{
  const actor=rig(),ground=(x,z)=>.08*x-.12*z
  const calls=[]
  function count(object,method){
    const original=object[method],index=calls.length
    calls.push(0)
    object[method]=function(...args){
      calls[index]++
      return original.apply(this,args)
    }
  }
  for(const leg of actor.children.slice(0,2))count(leg.children[0].children[0].rotation,'setFromQuaternion')
  count(actor.children[2].quaternion,'setFromEuler')
  for(let i=1;i<=12;i++){
    actor.position.z+=.05
    gait(actor,{id:5},16*i,true,null,ground)
    assert.deepEqual(calls,[i,i,i])
  }
})
