import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {ramCrew} from '../web/ram-crew.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b)
function men(heavy,team=0x488dc1){
  const body=new T.Group()
  return {body,pose:ramCrew(body,team,heavy)}
}
function count(body){
  let cost=0
  body.traverseVisible(m=>{
    if(!m.isMesh)return
    assert.ok(m.receiveShadow&&m.castShadow)
    cost+=m.geometry.index.count/3
  })
  return cost
}

for(const heavy of [false,true]){
  const type=heavy?'armoured':'uncovered'
  test(type+' crew keep all four hands on moving rails throughout a stride and recoil',()=>{
    const {body,pose}=men(heavy)
    assert.equal(body.children.length,2)
    for(const distance of [10,38,78])for(const swing of [-.23,0,.37]){
      const z=.72*Math.sin(swing),y=1.69-.72*Math.cos(swing)
      for(let i=0;i<20;i++){
        pose(distance,false,i*Math.PI/10,i?1:0,y,z)
        for(const [index,man] of body.children.entries()){
          const side=index?1:-1
          const find=key=>man.children.filter(m=>m.name==='crew-'+key)
          assert.equal(find('hand').length,2)
          for(const [j,hand] of find('hand').entries()){
            close(hand.position.x,side*.82)
            close(hand.position.y,y+.11)
            close(hand.position.z,z+(index===j?.11:-.28))
            const wrist=find('lower')[j]
            const end=new T.Vector3(0,-wrist.scale.y,0).applyQuaternion(wrist.quaternion).add(wrist.position)
            close(end.distanceTo(hand.position),0)
          }
          for(const arm of [...find('upper'),...find('lower')])close(arm.scale.y,.29*1.15)
          for(const leg of [...find('thigh'),...find('calf')])close(leg.scale.y,.38*1.15)
          const feet=find('shoe')
          close(Math.min(...feet.map(f=>f.position.y)),0)
          for(const part of [...feet,...find('calf')]){
            const bounds=new T.Box3().setFromObject(part,true)
            // The wheel axle caps end at 0.812 m from the centreline.
            assert.ok(side>0?bounds.min.x>.812:bounds.max.x<-.812)
          }
          if(!i){
            const bounds=new T.Box3().setFromObject(man,true)
            close(bounds.min.y,0)
            assert.ok(bounds.max.y>1.68&&bounds.max.y<1.82)
          }
        }
      }
    }
  })
  test(type+' crew retain shared geometry and separate team poses across LOD transitions',()=>{
    const a=men(heavy),b=men(heavy),c=men(heavy,0xc54020)
    const torso=body=>body.getObjectByName('crew-torso')
    const near=torso(a.body).geometry
    assert.equal(torso(b.body).geometry,near)
    assert.notEqual(torso(c.body).geometry,near)
    a.pose(5,false,0,1,.97,0)
    const left=a.body.children[1].getObjectByName('crew-shoe')
    const planted=left.position.z
    a.pose(5,false,Math.PI/6,1,.97,0)
    close(planted-left.position.z,.1)
    close(left.position.y,0)
    const costs=[]
    for(const distance of [5,36,90]){
      a.pose(distance,false,.21,1,.97,0)
      costs.push(count(a.body))
      a.body.traverseVisible(m=>{
        if(!m.isMesh)return
        for(const name of ['position','normal','color','finish'])
          assert.ok(m.geometry.attributes[name].array.every(Number.isFinite))
      })
    }
    assert.ok(costs[0]<5500&&costs[1]<3000&&costs[2]<1600)
    assert.ok(costs[0]>costs[1]&&costs[1]>costs[2])
    a.pose(5,true,0,0,.97,0)
    assert.equal(count(a.body),costs[1])
    a.pose(5,false,0,0,.97,0)
    assert.equal(torso(a.body).geometry,near)
    assert.notEqual(torso(a.body).position.y,torso(b.body).position.y)
  })
}
