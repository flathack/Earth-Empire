import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {fishingModel,fishingPose} from '../web/fishing.js'
import {frigates} from '../web/navy.js'

test('animated warship hulls and oars fit the shared coastal lane through every refit',()=>{
  const point=new Vector3()
  for(const level of frigates.keys()){
    const root=fishingModel('boat',0x4398cc,false,0,13,true,level)
    const entity={type:'boat',id:7,warRaft:true,frigateLevel:level,order:{type:'move'}}
    let beam=0,radius=0
    for(let time=0;time<6;time+=0.25){
      fishingPose(root,entity,time,7)
      root.updateMatrixWorld(true)
      root.children[0].traverseVisible(mesh=>{
        if(!mesh.isMesh)return
        const positions=mesh.geometry.attributes.position
        for(let i=0;i<positions.count;i++){
          point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld)
          beam=Math.max(beam,Math.abs(point.x))
          radius=Math.max(radius,Math.hypot(point.x,point.z))
        }
      })
    }
    assert.ok(beam>0&&beam<=1.5&&radius<=2.85,JSON.stringify({level,beam,radius}))
  }
})
