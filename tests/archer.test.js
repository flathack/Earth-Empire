import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {archery} from '../web/archery.js'
import {person,detail,pose} from '../web/people.js'
import {mountedFigure} from '../web/mounts.js'
import {releaseRig} from '../web/rig.js'

for(const unit of archery.filter(u=>u.gear==='bow')){
  test(unit.id+' keeps both hands, tips and arrow aligned across release and detail changes',()=>{
    const root=mountedFigure(unit.id,0x4398cc,1)??person(true,0x4398cc,1,'bow',unit.id)
    const actor=root.userData.rider??root
    const [pull,hold,neck]=actor.children[2].children
    const bow=hold.children[0].children[0]
    const {half,brace}=bow.userData
    const [wood,bottom,top,arrow]=bow.children
    const order={id:1,order:{type:'attack',target:2}}
    root.rotation.y=.72
    root.position.set(1,0,2)
    root.userData.shotCycle={time:100,cycle:400}
    const at=(joint,x=0,y=0,z=0)=>joint.localToWorld(new Vector3(x,y,z))
    const close=(a,b)=>assert.ok(a.distanceTo(b)<1e-6,a.distanceTo(b))
    const poseAt=t=>{
      pose(root,order,100+t,false)
      root.updateMatrixWorld(true)
    }
    for(let i=0;i<=100;i++){
      detail(root,[8,36,64][Math.floor(i/10)%3])
      poseAt(i*4)
      close(at(hold.children[0],0,-.329),at(bow))
      close(at(bottom),at(top))
      close(at(bottom,0,half),at(wood,0,-half,-brace))
      close(at(top,0,half),at(wood,0,half,-brace))
      assert.ok(Math.abs(at(top).distanceTo(at(top,0,half))-half*actor.scale.y)<1e-6)
      assert.ok(Math.abs(neck.rotation.y+actor.children[2].rotation.y-(actor.userData.shootAngle??0))<1e-8)
      if(i>=34){
        assert.equal(arrow.scale.y,1)
        close(at(pull.children[0],0,-.329),at(arrow))
        close(at(arrow),at(top))
      }else assert.ok(arrow.scale.y<.001)
      if(i===0||i===100)assert.ok(Math.abs(top.position.z+.60)<1e-8)
      if(i===25)assert.equal(top.position.z,-brace)
    }
    const fullyDrawn=at(arrow)
    poseAt(100)
    poseAt(400)
    close(at(arrow),fullyDrawn)
    pose(root,{id:1},700,false)
    assert.equal(top.position.z,-brace)
    assert.ok(arrow.scale.y<.001)
    releaseRig(root)
  })
}
