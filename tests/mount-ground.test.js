import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {gridHeight} from '../web/mount-ground.js'
import {mountedFigure,mountedUnits} from '../web/mounts.js'
import {pose,detail} from '../web/people.js'
import {releaseRig} from '../web/rig.js'

test('ground sampler matches vertical rays against both triangles and stretched edges',()=>{
  const geometry=new T.PlaneGeometry(1,1,6,6)
  const p=geometry.attributes.position,axis=[-8,-2,-1,0,1,2,8]
  for(let i=0;i<p.count;i++)p.setXYZ(i,axis[i%7],Math.cos(i*.76),axis[Math.floor(i/7)])
  const land=new T.Mesh(geometry),height=gridHeight(p,6)
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  for(let x=-7.6;x<8;x+=.41)for(let z=-7.61;z<8;z+=.53){
    ray.ray.origin.set(x,5,z)
    const actual=ray.intersectObject(land)[0].point.y
    assert.ok(Math.abs(height(x,z)-actual)<1e-8)
  }
})

for(const unit of mountedUnits)test(unit+' maintains stance on cross slopes, inclines and downhill turns',()=>{
  const node=mountedFigure(unit,0x4398cc,0)
  const {mount,rider,seat}=node.userData
  const height=(x,z)=>2+.17*x-.236*z
  const point=new T.Vector3()
  for(const yaw of [0,.82,Math.PI,4.74]){
    node.rotation.y=yaw
    for(let i=0;i<=24;i++){
      const x=1.6+i*Math.sin(yaw)*seat.stride/24,z=-3+i*Math.cos(yaw)*seat.stride/24
      node.position.set(x,height(x,z),z)
      const root=node.position.clone()
      detail(node,[7,38,64][i%3])
      pose(node,{id:0},i*40,i!==0,height)
      node.updateMatrixWorld(true)
      assert.ok(root.equals(node.position))
      assert.ok(rider.position.distanceTo(point.set(0,seat.y,seat.z).applyQuaternion(mount.quaternion).add(mount.position))<1e-8)
      for(const leg of mount.userData.legs){
        leg.foot.localToWorld(point.set(0,-leg.ankle,.03))
        const gap=point.y-height(point.x,point.z)
        const swing=i!==0&&(leg.phase+i/24)%1>.5
        assert.ok(gap>=-1e-7&&gap<(swing?.17:1e-7),unit+' '+[i,yaw,gap])
      }
      for(const wheel of mount.userData.wheels){
        mount.localToWorld(point.set(wheel.position.x,0,wheel.position.z))
        assert.ok(Math.abs(point.y-height(point.x,point.z))<1e-7)
      }
    }
  }
  pose(node,{id:0},2000,false)
  assert.ok(mount.rotation.x===0)
  assert.ok(mount.position.length()<1e-8)
  assert.ok(rider.position.distanceTo(point.set(0,seat.y,seat.z))<1e-8)
  releaseRig(node)
})

test('stationary feet reuse the contact pose until the map, position, facing or gait changes',()=>{
  let reads=0
  const height=(x,z)=>{reads++;return .08*x-.05*z}
  const node=mountedFigure('elephant-archer',0x4398cc,1)
  const frame=(moving=false,floor=height)=>pose(node,{id:1},100,moving,floor)
  frame()
  const first=reads
  assert.ok(first>0)
  frame()
  assert.equal(reads,first)
  node.rotation.y=.6
  frame()
  node.position.x=1
  frame()
  frame(true)
  frame()
  frame(false,(x,z)=>height(x,z))
  assert.equal(reads,6*first)
  releaseRig(node)
})
