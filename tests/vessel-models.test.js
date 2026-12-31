import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {fishingModel,fishingPose,dockPose} from '../web/fishing.js'
import {modelLevel,needsModelRebuild} from '../web/model-key.js'

function digest(model){
  model.updateMatrixWorld(true)
  let hash=2166136261,meshes=0,vertices=0
  model.traverse(node=>{
    if(!node.isMesh)return
    meshes++
    const positions=node.geometry.attributes.position.array
    vertices+=positions.length/3
    for(const value of positions)hash=Math.imul(hash^Math.round((value+10)*1e4),16777619)>>>0
  })
  return {hash:hash.toString(16),meshes,vertices}
}

function bounds(model){
  model.updateMatrixWorld(true)
  const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3())
  return {box,size}
}

test('boat refit levels use distinct finite models and keep the transport unchanged',()=>{
  const team=0x4398cc
  const models=Array.from({length:5},(_,level)=>fishingModel('boat',team,false,level))
  const signatures=models.map(digest)
  assert.equal(new Set(signatures.map(row=>row.hash)).size,5)
  assert.ok(signatures.every(row=>row.meshes>=3&&row.vertices>2000))
  for(const [level,model] of models.entries()){
    const {box,size}=bounds(model)
    assert.ok(box.min.toArray().every(Number.isFinite)&&box.max.toArray().every(Number.isFinite),`level ${level}`)
    assert.ok(size.z>2.85&&size.z<3,`level ${level} length ${size.z}`)
    assert.ok(size.y>1.05,`level ${level} height ${size.y}`)
    model.traverse(node=>{
      if(!node.isMesh)return
      assert.equal(node.castShadow,true,`level ${level} shadow`)
      assert.equal(node.receiveShadow,true,`level ${level} shadow receive`)
      for(const value of node.geometry.attributes.position.array)assert.ok(Number.isFinite(value))
    })
    const pose=fishingModel('boat',team,false,level)
    fishingPose(pose,{type:'boat',id:3},1.25)
    assert.ok(Number.isFinite(pose.children[0].position.y))
  }
  assert.ok(bounds(models[2]).size.y>bounds(models[1]).size.y)
  assert.ok(bounds(models[3]).size.x<bounds(models[0]).size.x)
  assert.ok(bounds(models[4]).size.y>bounds(models[3]).size.y)
  assert.deepEqual(digest(fishingModel('boat',team,true,4)),digest(fishingModel('boat',team,true,0)))
  assert.deepEqual(digest(fishingModel('boat',team,false,99)),digest(models[4]))
  assert.deepEqual(digest(fishingModel('boat',team,false,-2)),digest(models[0]))
  assert.deepEqual(digest(fishingModel('boat',team,false,1.5)),digest(models[0]))
})

test('each refit keeps a team-coloured marker and returns independent scene nodes',()=>{
  for(const team of [0x4398cc,0xd85b3f]){
    const color=new T.Color(team)
    for(let level=0;level<=4;level++){
      const first=fishingModel('boat',team,false,level),second=fishingModel('boat',team,false,level)
      assert.notEqual(first,second)
      assert.notEqual(first.children[0],second.children[0])
      let marked=false
      first.traverse(node=>{
        if(!node.isMesh||!node.geometry.attributes.color)return
        const values=node.geometry.attributes.color.array
        for(let i=0;i<values.length;i+=3)
          if(Math.abs(values[i]-color.r)<1e-6&&Math.abs(values[i+1]-color.g)<1e-6&&
            Math.abs(values[i+2]-color.b)<1e-6)marked=true
      })
      assert.equal(marked,true,`team marker at level ${level}`)
    }
  }
})

test('boat refits rebuild only the affected scene node and replay jumps restore the old level',()=>{
  const node={userData:{owner:0,unit:undefined,type:'boat',level:0}}
  const boat=level=>({owner:0,type:'boat',level})
  assert.equal(modelLevel(boat(undefined)),0)
  assert.equal(modelLevel(boat(3)),3)
  assert.equal(modelLevel({owner:0,type:'boat',transport:true,level:4}),0)
  assert.equal(modelLevel({owner:0,type:'dock',level:4}),0)
  assert.equal(needsModelRebuild(undefined,boat(0)),true)
  assert.equal(needsModelRebuild(node,boat(undefined)),false)
  assert.equal(needsModelRebuild(node,boat(0)),false)
  assert.equal(needsModelRebuild(node,boat(1)),true)
  node.userData.level=1
  assert.equal(needsModelRebuild(node,boat(1)),false)
  assert.equal(needsModelRebuild(node,boat(0)),true)
  const transport={userData:{owner:0,type:'boat',level:0,transport:true}}
  assert.equal(needsModelRebuild(transport,boat(0)),true)
  assert.equal(modelLevel(boat(5)),4)
  assert.equal(modelLevel(boat(-1)),0)
  assert.equal(needsModelRebuild(transport,{owner:0,type:'boat',transport:true,level:4}),false)
  assert.equal(needsModelRebuild(node,{owner:1,type:'boat',level:1}),true)
  assert.equal(needsModelRebuild(node,{owner:0,type:'boat',level:1,unit:'x'}),true)
  assert.equal(needsModelRebuild(node,{owner:0,type:'dock'}),true)
})

test('motor launches have adult seats, reachable steering wheels and open headroom',()=>{
  for(const [level,epoch] of [[3,11],[3,12],[4,13]]){
    const node=fishingModel('boat',0x4398cc,false,level,epoch)
    node.updateMatrixWorld(true)
    const top=(lateral,longitudinal)=>2-new T.Raycaster(
      new T.Vector3(lateral,2,longitudinal),new T.Vector3(0,-1,0)).intersectObject(node)[0].distance
    const floor=top(.14,-.07)
    assert.ok(Math.abs(floor-.2992)<1e-4)
    for(const side of [-.22,0,.22])for(const z of [-.58,-.34]){
      const seat=top(side,z)
      assert.ok(Math.abs(seat-floor-(side===0?.428:.420))<.002,JSON.stringify({side,z,seat,floor}))
    }
    const wheel=new T.Raycaster(new T.Vector3(0,floor+.8,-.45),new T.Vector3(0,0,1))
    const reach=wheel.intersectObject(node)[0].distance
    assert.ok(reach>.46&&reach<.55)
  }
})

test('rocking motor launches fit alongside either straight river quay',()=>{
  for(const [level,epoch] of [[3,11],[3,12],[4,13]]){
    const node=fishingModel('boat',0x4398cc,false,level,epoch)
    node.rotation.y=Math.PI/2
    for(const bank of [-1,1]){
      const dock=fishingModel('dock',0x4398cc,false,0,epoch)
      let edge=Infinity
      for(let i=0;i<=17;i++){
        dock.position.z=bank*(3.8+i/10)
        dockPose(dock,dock.position.z)
        const quay=new T.Box3().setFromObject(dock,true)
        edge=Math.min(edge,bank>0?quay.min.z:-quay.max.z)
      }
      assert.ok(edge>=2&&edge<2.11)
      node.position.z=bank*1.4
      for(let i=0;i<32;i++){
        fishingPose(node,{type:'boat',id:10},i*.25)
        const box=new T.Box3().setFromObject(node,true)
        assert.ok(Math.max(-box.min.z,box.max.z)<edge-.01)
      }
    }
  }
})

test('all fishing rigs fit the shared coastal lane through a rocking cycle',()=>{
  const point=new T.Vector3()
  for(const [level,epoch] of [[0,2],[1,4],[2,8],[3,11],[3,12],[4,13]]){
    const node=fishingModel('boat',0x4398cc,false,level,epoch)
    let turn=0,beam=0
    for(let i=0;i<32;i++){
      fishingPose(node,{type:'boat',id:10},i*.25)
      node.updateMatrixWorld(true)
      node.traverseVisible(mesh=>{
        if(!mesh.isMesh)return
        for(let j=0;j<mesh.geometry.attributes.position.count;j++){
          mesh.getVertexPosition(j,point).applyMatrix4(mesh.matrixWorld)
          turn=Math.max(turn,Math.hypot(point.x,point.z))
          beam=Math.max(beam,Math.abs(point.x))
        }
      })
    }
    assert.ok(turn>1.4&&turn<=1.66,level+' turn '+turn)
    assert.ok(beam>.4&&beam<=.67,level+' beam '+beam)
  }
})
