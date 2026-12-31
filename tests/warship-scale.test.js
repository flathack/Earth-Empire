import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {fishingModel,fishingPose} from '../web/fishing.js'
import {hunterModel,hunterPose} from '../web/hunter-model.js'
import {hunters} from '../web/submarine.js'
import {frigates} from '../web/navy.js'

for(const hunter of [0,1,2])test((hunter===2?'continental hunter':hunter?'hunter':'frigate')+' fits its coastal lane through every refit',()=>{
  const point=new Vector3()
  for(const level of (hunter?hunters:frigates).keys()){
    const root=hunter?hunterModel(level,0x4398cc,hunter===2):fishingModel('boat',0x4398cc,false,0,13,true,level)
    const entity={type:'boat',id:7,hunter,hunterLevel:level,warRaft:!hunter,frigateLevel:level,order:{type:'move'}}
    let beam=0,radius=0
    for(let time=0;time<6;time+=0.25){
      if(hunter)hunterPose(root,entity,time,7,false,true)
      else fishingPose(root,entity,time,7)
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
    assert.ok(beam>0&&beam<=(hunter===2?1.85:hunter?0.60:1.5)&&radius<=(hunter===2?6.65:hunter?2:2.85),JSON.stringify({level,beam,radius}))
  }
})
