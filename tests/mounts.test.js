import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {mountedFigure,mountedUnits} from '../web/mounts.js'
import {detail,pose} from '../web/people.js'
import {releaseRig} from '../web/rig.js'

function digest(model){
  model.updateMatrixWorld(true)
  let hash=2166136261,meshes=0,vertices=0
  model.traverse(node=>{
    if(!node.isMesh)return
    meshes++
    const p=node.geometry.attributes.position.array
    vertices+=p.length/3
    for(const value of p)hash=Math.imul(hash^Math.round((value+10)*1e4),16777619)>>>0
    if(node.material?.color)hash=Math.imul(hash^node.material.color.getHex(),16777619)>>>0
  })
  return {hash:hash.toString(16),meshes,vertices}
}

test('all mounted archer kinds have distinct finite models with team colour',()=>{
  assert.deepEqual([...mountedUnits].sort(),['cavalry-archer','chariot-archer','elephant-archer'])
  const team=0x4398cc
  const models=[...mountedUnits].map(unit=>mountedFigure(unit,team,3))
  const signatures=models.map(digest)
  assert.equal(new Set(signatures.map(s=>s.hash)).size,3)
  for(const [index,model] of models.entries()){
    assert.ok(model.userData.rider&&model.userData.mount)
    assert.ok(digest(model).meshes>15&&digest(model).vertices>2000)
    const box=new T.Box3().setFromObject(model,true),size=box.getSize(new T.Vector3())
    assert.ok(box.min.toArray().every(Number.isFinite)&&box.max.toArray().every(Number.isFinite))
    assert.ok(size.y>2&&size.y<4.2&&size.z>2&&size.z<4.2)
    let painted=false
    model.traverse(node=>{
      if(!node.isMesh)return
      assert.equal(node.castShadow,true)
      assert.equal(node.receiveShadow,true)
      if(node.material.color.getHex()===team)painted=true
      assert.ok(node.geometry.attributes.position.array.every(Number.isFinite))
    })
    assert.equal(painted,true,`team colour ${index}`)
  }
  assert.equal(mountedFigure('soldier',team,1),null)
})

test('mounted pose keeps rider finite, animates legs and survives detail/release',()=>{
  for(const [index,unit] of [...mountedUnits].entries()){
    const model=mountedFigure(unit,0x4398cc,index+1)
    detail(model,4)
    pose(model,{id:index+1,type:'soldier',order:null},0,true)
    model.updateMatrixWorld(true)
    const legs=model.userData.mount.userData.legs.map(({group})=>group.rotation.x)
    assert.ok(legs.some(value=>Math.abs(value)>.05),unit)
    pose(model,{id:index+1,type:'soldier',order:null},250,true)
    assert.ok(model.userData.mount.userData.legs.some(({group},i)=>Math.abs(group.rotation.x-legs[i])>.01),unit)
    if(unit==='cavalry-archer'){
      const [left,right]=model.userData.rider.children
      assert.ok(left.rotation.z<0&&right.rotation.z>0)
    }
    for(const child of model.children){
      child.updateMatrixWorld(true)
      child.traverse(node=>{if(node.isMesh)for(const value of node.matrixWorld.elements)assert.ok(Number.isFinite(value))})
    }
    assert.doesNotThrow(()=>releaseRig(model))
  }
})

test('mounts share geometry but keep gait, detail and wheel travel local',()=>{
  for(const unit of mountedUnits){
    const a=mountedFigure(unit,0x4398cc,0),b=mountedFigure(unit,0xc54d32,4)
    const parts=node=>{
      const list=[]
      node.userData.mount.traverse(n=>{if(n.isMesh)list.push(n.geometry)})
      return list
    }
    const original=parts(a),copy=parts(b)
    assert.equal(original.length,copy.length)
    assert.ok(original.every((g,i)=>g===copy[i]))
    const colours=new Set()
    b.userData.mount.traverse(n=>{if(n.isMesh)colours.add(n.material.color.getHex())})
    assert.ok(colours.has(0xc54d32)&&!colours.has(0x4398cc))
    detail(b,48)
    detail(a,7)
    const m=a.userData.mount.userData
    assert.ok(m.fine.length&&m.fine.every(n=>n.visible))
    assert.ok(b.userData.mount.userData.fine.every(n=>!n.visible))
    const span=a.userData.seat.stride
    let anchor
    for(let i=0;i<=100;i++){
      a.position.z=i*span/100
      pose(a,{id:0},i*16,true)
      a.updateMatrixWorld(true)
      for(const leg of m.legs){
        const sole=leg.foot.localToWorld(new T.Vector3(0,-leg.ankle,0))
        assert.ok(sole.y>=-1e-8&&sole.y<.15,unit+' '+sole.y)
        if(leg.phase===0&&i<=50){
          anchor??=sole.z
          assert.ok(Math.abs(sole.y)<1e-8&&Math.abs(sole.z-anchor)<1e-8,unit)
        }
      }
    }
    pose(a,{id:0},2000,false)
    for(const wheel of m.wheels)assert.ok(Math.abs(wheel.rotation.x-span/.39)<1e-8)
    for(const leg of b.userData.mount.userData.legs)assert.ok(leg.group.rotation.x===0)
    releaseRig(a)
    releaseRig(b)
  }
})
