import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {fishingModel,fishingPose} from '../web/fishing.js'
import {releaseRig} from '../web/rig.js'

const blue=0x4398cc,red=0xc54d32
const ship=(level,team=blue)=>fishingModel('boat',team,false,0,13,true,level)
const pose=(node,t)=>fishingPose(node,{type:'boat',warRaft:true,id:2,order:{type:'move'}},t,10)
const shapes=root=>{
  const meshes=[]
  root.traverseVisible(mesh=>{if(mesh.isMesh)meshes.push(mesh)})
  return meshes
}

test('all ten refits have distinct hulls, finite normals, shadows and a shared waterline',()=>{
  const sizes=new Set(),hulls=new Set()
  for(let level=1;level<=10;level++){
    const root=ship(level)
    pose(root,1)
    const rig=root.children[0]
    assert.equal(rig.name,'frigate-'+level)
    assert.equal(rig.userData.frigateLevel,level)
    const meshes=shapes(root)
    const details=root.getObjectByName('deck-fittings')
    const extra=details?shapes(details):[]
    assert.ok(meshes.length-extra.length<=6)
    assert.ok(extra.length<=3)
    let vertices=0
    for(const mesh of meshes){
      assert.ok(mesh.castShadow&&mesh.receiveShadow)
      for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
      if(!mesh.isSkinnedMesh)vertices+=mesh.geometry.attributes.position.count
    }
    const added=extra.reduce((n,m)=>n+m.geometry.attributes.position.count,0)
    assert.ok(vertices-added<33000)
    assert.ok(added<14000)
    const box=new T.Box3().setFromObject(root)
    assert.ok(box.min.y<-.32&&box.min.y>-.68&&box.max.y>1.3)
    const size=box.getSize(new T.Vector3())
    assert.ok(size.x<2.6&&size.z>3.4&&size.z<5.25)
    sizes.add(size.z.toFixed(2))
    hulls.add(meshes[0].geometry)
    releaseRig(root)
  }
  assert.equal(sizes.size,10)
  assert.equal(hulls.size,10)
})

test('rig animation is per ship, geometry is shared and the enemy uses different livery',()=>{
  for(let level=2;level<=10;level++){
    const own=ship(level),twin=ship(level),enemy=ship(level,red)
    const gear=level<=4?'oars':level<=7?'ensign':'fore-gun'
    const a=own.getObjectByName(gear),b=twin.getObjectByName(gear)
    const hull=shapes(own)[0].geometry
    assert.equal(hull,shapes(twin)[0].geometry)
    assert.equal(hull,shapes(enemy)[0].geometry)
    for(const [ship,colour] of [[own,blue],[enemy,red]])
      assert.ok(shapes(ship).some(m=>m.material.color.getHex()===colour))
    pose(own,.8)
    a.updateMatrix()
    b.updateMatrix()
    assert.ok(!a.matrix.equals(b.matrix))
    if(level<=4){
      assert.notEqual(own.userData.rider,twin.userData.rider)
      releaseRig(own)
      assert.ok(twin.getObjectByName('figure'))
      releaseRig(twin)
      releaseRig(enemy)
    }
  }
})

test('invalid levels fall back to the raft and civilian models ignore armament levels',()=>{
  for(const level of [-1,11,1.5,NaN])assert.equal(ship(level).children[0].name,'war-raft')
  assert.ok(!fishingModel('boat',blue,false,0,13,false,5).getObjectByName('frigate-5'))
})

test('deck fittings and watch use independent distance tiers on cloned ships',()=>{
  const e={id:1,type:'boat',warRaft:true}
  for(let level=5;level<=10;level++){
    const a=ship(level),b=ship(level,red)
    const gear=a.getObjectByName('deck-fittings'),crew=a.getObjectByName('deck-watch')
    const visible=(d,lite=false)=>{
      fishingPose(a,e,1,d,lite)
      return [gear.visible,gear.visible&&crew.visible]
    }
    assert.deepEqual(visible(10),[true,true])
    const near=shapes(a)
    assert.equal(shapes(crew).length,1)
    assert.equal(crew.children[0].geometry,b.getObjectByName('deck-watch').children[0].geometry)
    assert.equal(b.getObjectByName('deck-fittings').visible,false)
    assert.deepEqual(visible(19),[true,true])
    assert.deepEqual(visible(21),[true,false])
    assert.equal(shapes(a).length,near.length-1)
    assert.deepEqual(visible(33),[true,false])
    assert.deepEqual(visible(35),[false,false])
    assert.ok(shapes(a).length<near.length-1)
    assert.deepEqual(visible(9,true),[false,false])
    assert.deepEqual(visible(9),[true,true])
  }
})
