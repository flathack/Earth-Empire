import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {deer,deerSample,animateDeer,deerPose,beginDeerFall,animateDeerFall} from '../web/deer.js'
import {kernel} from '../web/kernel.js'

const flat=()=>0
function limits(mesh){
  const box=new T.Box3(),point=new T.Vector3(),p=mesh.geometry.attributes.position
  for(let i=0;i<p.count;i++)box.expandByPoint(point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld))
  return box
}
function hooves(node){
  node.updateMatrixWorld(true)
  const feet=[]
  node.traverse(n=>{if(n.name==='hoof')feet.push(n)})
  assert.equal(feet.length,4)
  return feet
}
test('stag shoulder, antlers and resting hooves match the metre scale',()=>{
  const stag=deer(),body=stag.getObjectByName('body'),head=stag.getObjectByName('skull')
  let muzzle=Infinity,antlers=0
  for(let frame=0;frame<240;frame++){
    deerPose(stag,frame/20,false)
    for(const foot of hooves(stag))assert.ok(Math.abs(limits(foot).min.y)<.001)
    const shoulder=limits(body).max.y,skull=limits(head)
    assert.ok(shoulder>1.15&&shoulder<1.17)
    muzzle=Math.min(muzzle,skull.min.y)
    antlers=Math.max(antlers,skull.max.y)
  }
  assert.ok(muzzle>=0&&muzzle<.03)
  assert.ok(antlers>2&&antlers<2.1)
  const fallen=deer(true),rest=new T.Box3().setFromObject(fallen,true)
  assert.ok(Math.abs(rest.min.y)<.001&&rest.max.y<.9)
  deerPose(fallen,2,true)
  assert.deepEqual(new T.Box3().setFromObject(fallen,true),rest)
})

test('walking deer plant three hooves and do not slide through the contact phase',()=>{
  for(const direction of [1,-1])for(const ticks of [1,2]){
    const stag=deer(),e={x:0,z:0,facing:direction*Math.PI/2}
    stag.userData.id=-2
    stag.rotation.y=e.facing
    deerSample(stag,e,0,false)
    let last=[],swings=new Set()
    for(let i=ticks;i<=20;i+=ticks){
      e.x+=kernel.deer_stride(40,0)*ticks*direction
      deerSample(stag,e,i,true)
      for(let j=1;j<=6*ticks;j++){
        animateDeer(stag,j/(6*ticks),flat)
        if(i<=4)continue
        const current=hooves(stag).map(foot=>limits(foot))
        assert.ok(current.filter(box=>box.min.y<.0001).length>=3)
        for(const [k,box] of current.entries()){
          assert.ok(box.min.y>-.001)
          if(box.min.y>.07)swings.add(k)
          if(box.min.y<.0001&&last[k]?.min.y<.0001)
            assert.ok(Math.abs(last[k].min.x-box.min.x)<.001)
        }
        last=current
      }
    }
    assert.equal(swings.size,4)
    assert.ok(Math.abs(stag.position.x-direction*1.2)<1e-6)
  }
})

test('ground samples, replay pause and discontinuous seeks use the current animal only',()=>{
  const stag=deer(),e={x:5,z:9,facing:0}
  const ground=(x,z)=>.08*z+.025*x
  deerSample(stag,e,0,false)
  deerSample(stag,{...e,z:10},85,false)
  animateDeer(stag,.25,ground)
  assert.equal(stag.position.z,10)
  for(const foot of hooves(stag)){
    const pos=foot.getWorldPosition(new T.Vector3())
    assert.ok(Math.abs(limits(foot).min.y-ground(pos.x,pos.z))<.001)
  }
  deerSample(stag,{...e,z:10.06},86,true)
  animateDeer(stag,.5,ground)
  const box=new T.Box3().setFromObject(stag,true)
  animateDeer(stag,.5,ground)
  assert.deepEqual(new T.Box3().setFromObject(stag,true),box)
  assert.ok(Math.abs(stag.position.z-10.03)<1e-8)
})

function poseMatrices(root){
  root.updateMatrixWorld(true)
  const result=[]
  root.traverse(n=>{if(n.isMesh)result.push(...n.matrixWorld.elements)})
  return result
}
function samePose(a,b){
  assert.equal(a.length,b.length)
  for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<1e-8,'matrix entry '+i)
}

for(const [pose,time,moving] of [['alert',0,false],['grazing',1.8,false],['walking',.68,true]]){
  test('fall from '+pose+' keeps contact and ends in the saved pose',()=>{
    const live=deer(),body=deer(true),rest=deer(true)
    for(const node of [live,body,rest]){
      node.rotation.y=1.17
      node.position.set(13.45,1.32,-8.7)
    }
    live.position.x-=.06
    deerPose(live,time,moving)
    const start=poseMatrices(live),end=poseMatrices(rest)
    beginDeerFall(body,live,42)
    samePose(poseMatrices(body),start)
    let previous=Infinity
    for(let i=0;i<=90;i++){
      animateDeerFall(body,42+i/10)
      const bounds=new T.Box3().setFromObject(body,true)
      assert.ok(Math.abs(bounds.min.y-body.position.y)<.001)
      const y=body.children[0].localToWorld(new T.Vector3(0,.9,0)).y
      assert.ok(y<previous+.002)
      previous=y
      if(i===40){
        const paused=poseMatrices(body)
        animateDeerFall(body,46)
        samePose(poseMatrices(body),paused)
        assert.ok(y-body.position.y>.4&&y-body.position.y<.65)
      }
    }
    samePose(poseMatrices(body),end)
    animateDeerFall(body,42)
    samePose(poseMatrices(body),end)
    samePose(poseMatrices(live),start)
  })
}
