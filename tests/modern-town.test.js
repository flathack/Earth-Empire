import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3,Triangle} from 'three'
import {continentalTown} from '../web/continental-town.js'
import {lodgeModel} from '../web/lodges.js'
import {roofDetail} from '../web/lodge.js'
import {footprint} from '../web/construction.js'

for(const large of [false,true])test('modern council footprint, access, team, roof and LOD '+(large?'continental':'compact'),()=>{
  const make=(epoch,color=0x4398cc)=>large?continentalTown('town',color,epoch):lodgeModel('town',null,color,epoch)
  const radius=footprint({type:'town',housing:large?2:undefined})
  const z=large?2.5:1.55
  const path=new Box3(new Vector3(-.89,.141,z+.051),new Vector3(.89,2.339,z+1))
  const roofs=new Set()
  for(const [epoch,stage] of [[12,3],[13,3],[14,4],[15,5]]){
    const hall=make(epoch),red=make(epoch,0xc54d32)
    assert.equal(hall.userData.townStage,stage)
    assert.equal(hall.getObjectByName('town-team').material.color.getHex(),0x4398cc)
    assert.equal(red.getObjectByName('town-team').material.color.getHex(),0xc54d32)
    const shell=hall.getObjectByName('town-shell')
    const near=shell.geometry
    roofs.add(near)
    for(const distance of [21,50]){
      roofDetail(hall,distance)
      assert.equal(red.getObjectByName('town-shell').geometry,near)
      for(const mesh of hall.children){
        const p=mesh.geometry.attributes.position
        const triangle=new Triangle()
        for(let i=0;i<p.count;i+=3){
          triangle.a.fromBufferAttribute(p,i)
          triangle.b.fromBufferAttribute(p,i+1)
          triangle.c.fromBufferAttribute(p,i+2)
          for(const v of [triangle.a,triangle.b,triangle.c]){
            assert.ok(Math.hypot(v.x,v.z)<=radius)
            assert.ok(v.y>=-.021&&v.y<=9)
          }
          if(mesh.name!=='town-door'&&path.intersectsTriangle(triangle))assert.fail(mesh.name+' blocks approach '+JSON.stringify(triangle))
        }
      }
    }
    const far=shell.geometry
    assert.ok(far.attributes.position.count<near.attributes.position.count)
    roofDetail(hall,36)
    assert.equal(shell.geometry,far)
    roofDetail(hall,33)
    assert.equal(shell.geometry,near)
    roofDetail(hall,10,true)
    assert.equal(shell.geometry,far)
  }
  assert.equal(roofs.size,3)
})

test('close camera clears the taller roofs of later town centres',async()=>{
  const {cameraPitch}=await import('../web/camera.js')
  const town={type:'town',owner:0,x:0,z:9}
  const angle=player=>cameraPitch({x:0,z:0},13,0,1,[town],[player])
  assert.equal(angle(null),angle({epoch:3}))
  for(const epoch of [5,7,9,12,15])assert.ok(angle({epoch})>angle({epoch:3}),epoch)
})
