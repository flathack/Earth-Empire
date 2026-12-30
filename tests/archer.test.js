import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from 'three'
import {archery} from '../web/archery.js'
import {person,detail,pose} from '../web/people.js'
import {mountedFigure,mountedUnits} from '../web/mounts.js'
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

// Sample the actual skinned vertices. Joint transforms alone would also
// pass with a displaced palm mesh or a missing grip in a lower LOD.
function boundsIn(skin,bone,frame,palm=false){
  const index=skin.skeleton.bones.indexOf(bone)
  const {skinIndex,position}=skin.geometry.attributes
  const transform=frame.matrixWorld.clone().invert().multiply(skin.matrixWorld)
  const box=new Box3(),point=new Vector3()
  for(let i=0;i<skinIndex.count;i++){
    if(skinIndex.getX(i)!==index)continue
    // Exclude the forearm above the wrist in the rest pose.
    if(palm&&point.fromBufferAttribute(position,i).applyMatrix4(skin.skeleton.boneInverses[index]).y>-.265)continue
    skin.getVertexPosition(i,point).applyMatrix4(transform)
    box.expandByPoint(point)
  }
  assert.ok(!box.isEmpty())
  return box
}

for(const unit of archery.filter(u=>mountedUnits.has(u.id))){
  test(unit.id+' keeps the saddle and skinned grip aligned on a slope in each LOD',()=>{
    const root=mountedFigure(unit.id,0x4398cc,1,unit.from)
    const {mount,rider,seat}=root.userData
    const skin=rider.getObjectByName('figure')
    const [pull,hold]=rider.children[2].children
    const fore=hold.children[0],bow=fore.children[0]
    const terrain=(x,z)=>.16*x-.13*z
    root.rotation.y=.72
    const levels=new Set()
    for(const [type,time] of [['idle',0],['move',200],['move',400],['attack',600],['attack',700],['attack',800],['attack',1000]]){
      const moving=type==='move'
      if(moving)root.translateZ(seat.stride/4)
      root.position.y=terrain(root.position.x,root.position.z)
      for(const distance of [7,38,72]){
        detail(root,distance)
        pose(root,{id:1,order:{type}},time,moving,terrain,type==='attack'?{time:600,cycle:400}:undefined)
        root.updateMatrixWorld(true)
        levels.add(skin.geometry)
        // Seat offsets are in wrapper units, independent of the horse mesh scale.
        const anchor=mount.localToWorld(new Vector3(0,seat.y,seat.z).divide(mount.scale))
        assert.ok(anchor.distanceTo(rider.getWorldPosition(new Vector3()))<1e-6)
        const grip=boundsIn(skin,bow,bow)
        assert.ok(grip.containsPoint(new Vector3()))
        assert.ok(boundsIn(skin,fore,bow,true).containsPoint(grip.getCenter(new Vector3())))
        const arrow=bow.children[3]
        if(type==='attack'&&time>=800){
          assert.equal(arrow.scale.y,1)
          assert.ok(boundsIn(skin,pull.children[0],arrow,true).containsPoint(new Vector3()))
        }else assert.ok(arrow.scale.y<.001)
      }
    }
    assert.equal(levels.size,3)
    releaseRig(root)
  })
}
