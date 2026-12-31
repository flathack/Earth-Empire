import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {fishingModel,fishingPose} from '../web/fishing.js'

const blue=0x4398cc,red=0xd85b3f
const ship=(level,team=blue)=>fishingModel('boat',team,true,0,13,false,0,level)
const entity={type:'boat',id:7,transport:true,order:{type:'land'}}
const fixtures=['','port-oars','starboard-oars','ensign','cargo-hook','radar']

function visible(root){
  const meshes=[]
  root.traverseVisible(node=>{if(node.isMesh)meshes.push(node)})
  return meshes
}
function triangles(meshes){
  return meshes.reduce((n,m)=>n+(m.geometry.index??m.geometry.attributes.position).count/3,0)
}

test('transport hulls are distinct at the same epoch with finite wet and dry sections',()=>{
  const counts=new Set()
  for(let level=0;level<=5;level++){
    const root=ship(level),rig=root.children[0]
    assert.equal(rig.name,'transport-'+level)
    assert.equal(rig.userData.ferryLevel,level)
    const box=new T.Box3().setFromObject(root)
    assert.ok(box.min.y<-.1&&box.max.y>1.3)
    assert.ok(box.min.z< -1.5&&box.max.z>1.5)
    assert.ok(box.min.x<-.4&&box.max.x>.4)
    for(const mesh of visible(root)){
      assert.ok(mesh.castShadow&&mesh.receiveShadow)
      for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
    }
    counts.add(triangles(visible(root)))
  }
  assert.equal(counts.size,6)
  for(const bad of [undefined,-1,1.7,6,NaN])assert.equal(ship(bad).children[0].name,'transport-0')
  assert.equal(fishingModel('boat',blue,true,4,13).children[0].name,'transport-0')
  assert.equal(fishingModel('boat',blue,false,4,13,false,0,5).children[0].userData.ferryLevel,undefined)
})

test('each refit shares geometry across teams with independent paint and motion',()=>{
  for(let level=1;level<=5;level++){
    const first=ship(level),other=ship(level,red)
    const a=visible(first),b=visible(other)
    assert.ok(a.some((mesh,i)=>mesh.material.color.getHex()===blue&&b[i].material.color.getHex()===red))
    for(const [i,mesh] of a.entries())assert.equal(mesh.geometry,b[i].geometry)
    const part=first.getObjectByName(fixtures[level]),copy=other.getObjectByName(fixtures[level])
    assert.notEqual(part,copy)
    const rest=copy.quaternion.clone()
    fishingPose(first,entity,.5,9)
    const pose=part.quaternion.clone()
    fishingPose(first,entity,1.1,9)
    assert.ok(!part.quaternion.equals(pose))
    assert.ok(copy.quaternion.equals(rest))
    assert.ok(visible(first).some(m=>m.material.color.getHex()===blue))
  }
})

test('distance and lite mode shed fittings without dropping the silhouette or team stripe',()=>{
  for(let level=1;level<=5;level++){
    const root=ship(level),detail=root.getObjectByName('ferry-detail')
    fishingPose(root,entity,2,32)
    assert.equal(detail.visible,true)
    const close=visible(root)
    assert.ok(close.length<=7)
    for(const [distance,lite] of [[32.01,false],[8,true],[Infinity,false]]){
      fishingPose(root,entity,3,distance,lite)
      assert.equal(detail.visible,false)
      const far=visible(root)
      assert.ok(far.length<=3&&far.some(m=>m.material.color.getHex()===blue))
      assert.ok(triangles(far)<triangles(close)*.55)
    }
    fishingPose(root,entity,4,7)
    assert.equal(detail.visible,true)
    assert.equal(triangles(visible(root)),triangles(close))
  }
})

test('all animated transport fittings stay inside the coastal lane and turn reserve',()=>{
  const v=new T.Vector3()
  for(let level=0;level<6;level++){
    const root=ship(level)
    let side=0,turn=0
    for(const distance of [7,65])for(let i=0;i<24;i++){
      fishingPose(root,entity,i/4,distance)
      root.updateMatrixWorld(true)
      for(const mesh of visible(root)){
        const attr=mesh.geometry.attributes.position
        for(let j=0;j<attr.count;j++){
          v.fromBufferAttribute(attr,j).applyMatrix4(mesh.matrixWorld)
          side=Math.max(side,Math.abs(v.x))
          turn=Math.max(turn,Math.hypot(v.x,v.z))
        }
      }
    }
    assert.ok(side>.4&&side<=1.5,'beam '+level+' '+side)
    assert.ok(turn>1.5&&turn<=2.85,'turn '+level+' '+turn)
  }
})
