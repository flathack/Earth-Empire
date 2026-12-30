import {mountCrowd} from '../web/mount-crowd.js'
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

test('mount detail reduces triangles without losing the pose or changing another instance',()=>{
  for(const unit of mountedUnits){
    const a=mountedFigure(unit,0x4398cc,1),b=mountedFigure(unit,0xc54d32,2)
    pose(a,{id:1},100,true)
    const mount=a.userData.mount
    const sample=(node,d,lite=false)=>{
      detail(node,d,lite)
      const meshes=[]
      node.userData.mount.traverseVisible(p=>{
        if(p.isMesh)meshes.push(p.geometry)
      })
      return meshes
    }
    const count=meshes=>meshes.reduce((sum,g)=>sum+g.index.count/3,0)
    const poseState=()=>mount.userData.legs.flatMap(({group,shin,foot})=>
      [group.rotation.x,shin.rotation.x,foot.rotation.x,foot.position.y])
    const state=poseState()
    const near=sample(a,7),mid=sample(a,38),far=sample(a,64)
    assert.ok(count(mid)<count(near)*.4,unit)
    assert.ok(count(far)<count(mid)*.75,unit)
    const same=(actual,expected)=>{
      assert.equal(actual.length,expected.length)
      assert.ok(actual.every((g,i)=>g===expected[i]))
    }
    same(sample(b,7),near)
    same(sample(a,53),far)
    same(sample(a,48),mid)
    same(sample(a,53),mid)
    same(sample(a,7,true),mid)
    same(sample(a,7),near)
    assert.deepEqual(poseState(),state)
    releaseRig(a)
    releaseRig(b)
  }
})

test('mount instancing respects materials, camera, pose and removal',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,100)
  camera.position.z=15
  camera.updateMatrixWorld()
  const crowd=mountCrowd(scene)
  const nodes=Array.from({length:10},(_,i)=>mountedFigure('cavalry-archer',i<5?0x4398cc:0xc54d32,i))
  const mounts=nodes.map(n=>n.userData.mount)
  for(const [i,n] of nodes.entries()){
    n.position.x=i===9?100:i-4
    detail(n,38)
    pose(n,{id:i},125,true)
    scene.add(n)
  }
  scene.updateMatrixWorld()
  const batches=()=>scene.children.filter(n=>n.isInstancedMesh)
  const visible=()=>mounts.map(m=>{
    const parts=[]
    m.traverseVisible(o=>{if(o.isMesh)parts.push(o.id)})
    return parts
  })
  const before=visible()
  crowd.prepare(mounts,camera)
  const flags=batches().filter(n=>[0x4398cc,0xc54d32].includes(n.material.color.getHex()))
  assert.deepEqual(flags.map(n=>n.count).sort(),[4,5])
  for(const group of batches()){
    for(let i=0;i<group.count;i++){
      const matrix=new T.Matrix4()
      group.getMatrixAt(i,matrix)
      assert.ok(Math.abs(matrix.elements[12])<6)
    }
  }
  crowd.restore()
  assert.deepEqual(visible(),before)
  crowd.prepare(mounts.slice(0,3),camera)
  assert.equal(batches().length,0)
  for(const node of nodes)releaseRig(node)
})

test('distant mounts share simplified finishes and recover the original on approach',()=>{
  for(const kind of mountedUnits){
    const first=mountedFigure(kind,0x4398cc,1),second=mountedFigure(kind,0xc54d32,4)
    const surfaces=node=>{
      const list=[]
      node.userData.mount.traverse(n=>{if(n.isMesh&&!n.userData.fine)list.push(n.material)})
      return list
    }
    const original=surfaces(first)
    detail(first,64)
    const distant=surfaces(first)
    detail(second,64)
    const shared=surfaces(second)
    const indices=original.flatMap((m,i)=>m.name?[i]:[])
    assert.ok(indices.length)
    for(const i of indices){
      assert.notEqual(original[i],distant[i])
      assert.equal(distant[i],shared[i])
      assert.equal(distant[i].normalMap,null)
    }
    detail(first,38)
    const recovered=surfaces(first)
    for(const i of indices)assert.equal(recovered[i],original[i])
  }
})

test('rigid fittings track their own joint across terrain, turns and detail changes',()=>{
  for(const kind of mountedUnits){
    const actor=mountedFigure(kind,0x4398cc,1)
    const other=mountedFigure(kind,0x4398cc,1)
    const matrices=new Set()
    other.traverse(o=>matrices.add(o.matrixWorld))
    let aliases=0
    for(const [i,distance] of [7,64,38,7].entries()){
      actor.position.set(i,.15*i,-i*.5)
      actor.rotation.y=.27*i
      detail(actor,distance)
      pose(actor,{id:1},i*170,true,(x,z)=>.12*x-.04*z)
      actor.updateMatrixWorld()
      function check(o,parent){
        const local=new T.Matrix4().compose(o.position,o.quaternion,o.scale)
        const expected=parent.clone().multiply(local)
        if(o.isMesh){
          assert.ok(!matrices.has(o.matrixWorld))
          if(o.matrixWorld===o.parent.matrixWorld)aliases++
          assert.deepEqual(o.matrixWorld.elements,expected.elements)
        }
        for(const child of o.children)if(child.visible)check(child,expected)
      }
      check(actor.userData.mount,actor.matrixWorld)
    }
    assert.ok(aliases>0)
  }
})

for(const unit of ['elephant-archer','war-elephant']){
  test(unit+' trunk follows distance across detail levels and rests without affecting another rider',()=>{
    const a=mountedFigure(unit,0x4398cc,1),b=mountedFigure(unit,0xc54d32,2)
    const base=a.getObjectByName('trunk-base'),tip=a.getObjectByName('trunk-tip')
    const other=b.getObjectByName('trunk-tip')
    assert.equal(tip.parent,base)
    const end=new T.Vector3(.071,-.31,.327)
    const atRest=tip.localToWorld(end.clone())
    let maxTravel=0
    for(let i=0;i<=120;i++){
      detail(a,[7,38,64][Math.floor(i/40)%3])
      a.position.z=i*a.userData.seat.stride/120
      pose(a,{id:1},i*12,true)
      const point=tip.localToWorld(end.clone()).sub(a.position)
      assert.ok(point.y>.19&&point.y<.85)
      assert.ok(Math.abs(point.x)<.2)
      maxTravel=Math.max(maxTravel,point.distanceTo(atRest))
      assert.equal(Math.abs(other.rotation.x),0)
      if(i===0)assert.ok(tip.rotation.x<0)
    }
    assert.ok(maxTravel>.1)
    pose(a,{id:1},1500,false)
    assert.ok(tip.localToWorld(end.clone()).sub(a.position).distanceTo(atRest)<1e-8)
    releaseRig(a)
    releaseRig(b)
  })
}

test('equine forelegs and hindlegs differ anatomically while elephant trunk creases stay irregular',async()=>{
  const {kernel}=await import('../web/kernel.js')
  const horse=mountedFigure('cavalry-archer',0x4398cc,1)
  const legs=horse.userData.mount.userData.legs
  const fore=legs.find(l=>l.front>0),hind=legs.find(l=>l.front<0)
  const boxOf=group=>new T.Box3().setFromObject(group,true)
  const foreShin=boxOf(fore.shin.children.find(c=>c.isMesh))
  const hindShin=boxOf(hind.shin.children.find(c=>c.isMesh))
  // Hindleg hock projects clearly further back than the foreleg carpus.
  assert.ok(hindShin.min.z<foreShin.min.z-.05)
  const foreHoof=boxOf(fore.foot.children.find(c=>c.isMesh))
  const hindHoof=boxOf(hind.foot.children.find(c=>c.isMesh))
  // Front hoof is slightly wider than the hind hoof; both sit flush at -ankle.
  assert.ok((foreHoof.max.x-foreHoof.min.x)>(hindHoof.max.x-hindHoof.min.x))
  assert.ok(Math.abs(foreHoof.min.y+fore.ankle)<1e-6)
  assert.ok(Math.abs(hindHoof.min.y+hind.ankle)<1e-6)
  releaseRig(horse)

  // Organic trunk creases: anterior > ventral, tapered to 1 at ends, non-periodic.
  assert.equal(kernel.trunk_crease(0,0,14,1),1)
  assert.equal(kernel.trunk_crease(1,0,14,1),1)
  let frontMax=0,backMax=0
  for(let i=1;i<100;i++){
    const t=i/100
    frontMax=Math.max(frontMax,Math.abs(kernel.trunk_crease(t,0,14,1)-1))
    backMax=Math.max(backMax,Math.abs(kernel.trunk_crease(t,Math.PI,14,1)-1))
  }
  assert.ok(frontMax>backMax*1.8)
})
