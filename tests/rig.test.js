import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Raycaster} from 'three'
import {person,pose,detail} from '../web/people.js'
import {releaseRig} from '../web/rig.js'

function mesh(root){
  const visible=[]
  root.traverseVisible(n=>{if(n.isMesh)visible.push(n)})
  assert.equal(visible.length,1)
  assert.ok(visible[0].isSkinnedMesh)
  return visible[0]
}

test('LOD hysteresis preserves independent skeletons and shared geometry',()=>{
  const a=person(true,0x4398cc,1),b=person(true,0x4398cc,4)
  const skin=mesh(a),mid=skin.geometry
  assert.equal(mid,mesh(b).geometry)
  assert.notEqual(skin.skeleton,mesh(b).skeleton)
  detail(a,17)
  const near=skin.geometry
  assert.ok(near.index.count>mid.index.count)
  detail(a,20)
  assert.equal(skin.geometry,near)
  detail(a,22)
  assert.equal(skin.geometry,mid)
  detail(a,57)
  const far=skin.geometry
  assert.ok(far.index.count<mid.index.count)
  detail(a,51)
  assert.equal(skin.geometry,far)
  detail(a,49)
  assert.equal(skin.geometry,mid)
  detail(a,2,true)
  assert.equal(skin.geometry,mid)
  detail(a,33,true)
  detail(a,30,true)
  assert.equal(skin.geometry,far)
  assert.equal(mesh(a),skin)
  skin.skeleton.computeBoneTexture()
  let disposed=false
  skin.skeleton.boneTexture.addEventListener('dispose',()=>disposed=true)
  releaseRig(a)
  assert.ok(disposed)
  assert.equal(mesh(b).geometry,mid)
  releaseRig(b)
})

test('unused geometry is evicted while active variants remain resident',()=>{
  const a=person(false,1,1),b=person(false,2,1)
  let active=0,unused=0
  mesh(a).geometry.addEventListener('dispose',()=>active++)
  mesh(b).geometry.addEventListener('dispose',()=>unused++)
  releaseRig(b)
  for(let i=3;i<17;i++)releaseRig(person(false,i,1))
  assert.equal(active,0)
  assert.equal(unused,1)
  releaseRig(a)
})

test('live variant LOD tiers stay resident across camera zooms and retire once released',()=>{
  const units=Array.from({length:16},(_,i)=>person(true,0x100+i,i%3,'rifle'))
  const nearGeos=units.map(u=>{
    detail(u,12)
    return mesh(u).geometry
  })
  let disposedWhileLive=0
  for(const g of nearGeos)g.addEventListener('dispose',()=>disposedWhileLive++)
  // Zoom all 16 live variants out to LOD 2 and back to LOD 0: none may be evicted.
  for(const u of units)detail(u,70)
  assert.equal(disposedWhileLive,0)
  for(const [i,u] of units.entries()){
    detail(u,12)
    assert.equal(mesh(u).geometry,nearGeos[i])
  }
  // Once released, their parked geometries retire through the idle cap.
  for(const u of units)detail(u,70)
  for(const u of units)releaseRig(u)
  assert.ok(disposedWhileLive>0)
})

test('normalized weights, grounded boots and accurate selection in world space',()=>{
  const v=new Vector3()
  for(const soldier of [false,true]){
    const root=person(soldier,0x4398cc,2),skin=mesh(root)
    root.rotation.y=.35
    for(const distance of [12,38,78]){
      detail(root,distance)
      const {skinIndex,skinWeight,finish}=skin.geometry.attributes
      assert.equal(finish.count,skinIndex.count)
      const feet=[]
      for(let i=0;i<skinIndex.count;i++){
        const w=skinWeight.array.subarray(i*4,i*4+4)
        assert.ok(Math.abs(w[0]+w[1]+w[2]+w[3]-1)<1e-6)
        if([2,5].includes(skinIndex.getX(i)))feet.push(i)
      }
      assert.ok(feet.length)
      for(let frame=0;frame<60;frame++){
        root.position.set(13,2,7+frame*.03)
        pose(root,{id:2},frame*16,true)
        root.updateMatrixWorld(true)
        skin.skeleton.update()
        let floor=Infinity
        for(const i of feet)floor=Math.min(floor,skin.getVertexPosition(i,v).y)
        assert.ok(Math.abs(floor)<.01,'sole '+floor)
      }
      const ray=new Raycaster(new Vector3(13,3.2,root.position.z+3),new Vector3(0,0,-1))
      assert.ok(ray.intersectObject(skin).length)
    }
    releaseRig(root)
  }
})

test('work equipment follows the order, resource, LOD and return trip',()=>{
  const root=person(false,0x4398cc,4)
  const skin=mesh(root)
  function act(type,resource,returning=false,moving=false){
    pose(root,{id:4,resource,order:{type,returning}},940,moving)
    root.updateMatrixWorld(true)
    assert.equal(mesh(root),skin)
    return skin.geometry
  }
  for(const distance of [12,38,78]){
    detail(root,distance)
    const empty=act('gather','food'),axe=act('gather','wood'),pick=act('gather','iron')
    const hammer=act('repair')
    assert.equal(new Set([empty,axe,pick,hammer]).size,4)
    assert.equal(act('build'),hammer)
    assert.equal(act('gather','gold'),pick)
    assert.equal(act('gather','stone'),pick)
    assert.equal(act('gather','wood'),axe)
    assert.equal(act('gather','wood',true),empty)
    assert.equal(act('build',null,false,true),empty)
  }
  releaseRig(root)
})

test('rifle and mortar grips survive LOD, recoil and return to rest',()=>{
  for(const gear of ['rifle','mortar']){
    const unit=person(true,0x4398cc,1,gear)
    const e={id:1}
    const angles=()=>unit.children[2].children.slice(0,2).flatMap(arm=>{
      const fore=arm.children[0]
      return [arm,fore,...fore.children].flatMap(bone=>bone.quaternion.toArray())
    })
    pose(unit,e,0,false)
    const rest=angles()
    detail(unit,70)
    pose(unit,e,250,false)
    assert.deepEqual(angles(),rest)
    pose(unit,e,250,true)
    assert.notDeepEqual(angles(),rest)
    e.order={type:'attack'}
    pose(unit,e,250,false)
    const recoil=angles()
    assert.notDeepEqual(recoil,rest)
    detail(unit,12)
    pose(unit,e,100,false)
    assert.notDeepEqual(angles(),recoil)
    pose(unit,e,250,false)
    assert.deepEqual(angles(),recoil)
    delete e.order
    pose(unit,e,500,false)
    assert.deepEqual(angles(),rest)
    releaseRig(unit)
  }
})

test('polearms clear the ground and pivot at the palm through stride and thrust',()=>{
  const point=new Vector3(),palm=new Vector3()
  for(const gear of ['spear','pike','halberd']){
    const unit=person(true,0x4398cc,0,gear),skin=mesh(unit)
    const fore=unit.children[2].children[1].children[0]
    const shaft=fore.children[0]
    const bone=skin.skeleton.bones.indexOf(shaft)
    for(const distance of [10,38,64]){
      detail(unit,distance)
      const {position,skinIndex}=skin.geometry.attributes
      const ends=[]
      for(let i=0;i<position.count;i++){
        if(skinIndex.getX(i)!==bone)continue
        point.fromBufferAttribute(position,i).applyMatrix4(skin.skeleton.boneInverses[bone])
        if(point.y< -1)ends.push(point.clone())
      }
      assert.ok(ends.length)
      for(const type of ['idle','move','attack']){
        for(let i=0;i<=100;i++){
          if(type==='move')unit.position.z+=.0136
          pose(unit,{id:0,order:{type}},i*10,type==='move')
          unit.updateMatrixWorld(true)
          palm.set(0,-.329,0).applyMatrix4(fore.matrixWorld)
          assert.ok(point.setFromMatrixPosition(shaft.matrixWorld).distanceTo(palm)<1e-6)
          for(const end of ends)assert.ok(point.copy(end).applyMatrix4(shaft.matrixWorld).y>=0,gear+' '+type)
        }
      }
    }
    releaseRig(unit)
  }
})
