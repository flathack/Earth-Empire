import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {hand} from '../web/anatomy.js'
import {detail,person,pose} from '../web/people.js'
import {releaseRig} from '../web/rig.js'
import {finishes} from '../web/garment.js'

// Surface distance to the tapered wooden handle, independently of the grip generator.
function gap(x,y,z){
  const u=(z+105)/195
  return (Math.hypot(x/(23-6*u),(y+329)/(20-4*u))-1)*(20-4*u)
}

test('palm, thumb and each finger touch the tool shaft without sinking into it',()=>{
  const geometry=hand(0xad7754,1,'tool'),p=geometry.attributes.position
  // The six patches share a buffer but not indices across anatomical creases.
  const neighbors=Array.from({length:p.count},()=>[])
  const ix=geometry.index.array
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++)
    neighbors[ix[i+j]].push(ix[i+(j+1)%3])
  // A chord between adjacent finger rings can sit deeper than either vertex.
  // Sample the triangle interiors and allow up to 1.1 mm of pad compression.
  const point=new Vector3()
  for(let i=0;i<ix.length;i+=3){
    const [a,b,c]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(p,ix[i+j]).multiplyScalar(1000))
    for(let u=0;u<=12;u++)for(let v=0;v<=12-u;v++){
      point.copy(a).multiplyScalar(u/12).addScaledVector(b,v/12).addScaledVector(c,(12-u-v)/12)
      assert.ok(gap(point.x,point.y,point.z)>-1.1)
    }
  }
  const seen=new Set(),contacts=[]
  for(let start=0;start<p.count;start++){
    if(seen.has(start))continue
    const todo=[start]
    let min=Infinity
    while(todo.length){
      const i=todo.pop()
      if(seen.has(i))continue
      seen.add(i)
      todo.push(...neighbors[i])
      min=Math.min(min,gap(1000*p.getX(i),1000*p.getY(i),1000*p.getZ(i)))
    }
    contacts.push(min)
  }
  assert.equal(contacts.length,6)
  assert.ok(contacts.every(mm=>mm>-.1&&mm<.8),contacts.join(', '))
})

for(const [tool,type,resource] of [['axe','gather','wood'],['pick','gather','stone'],['hammer','build']]){
  test(tool+' keeps its grip, shaft and leather bands attached through work and LOD changes',()=>{
    for(let id=0;id<6;id++){
      const root=person(false,0x4398cc,id)
      for(const distance of [4,38,78,4]){
        detail(root,distance)
        for(const ms of [0,220,460,710]){
          pose(root,{id,type:'villager',order:{type},resource},ms,false)
          root.updateMatrixWorld(true)
          const mesh=root.getObjectByName('figure')
          const {bones}=mesh.skeleton
          const fore=bones.findIndex(b=>b.parent.position.x>.1&&Math.abs(b.position.y+.296)<.001)
          assert.ok(fore>=0)
          const inverse=bones[fore].matrixWorld.clone().invert().multiply(mesh.matrixWorld)
          const {skinIndex,position,finish}=mesh.geometry.attributes
          const v=new Vector3()
          let bands=0,wood=0,contact=0
          for(let i=0;i<position.count;i++){
            if(skinIndex.getX(i)!==fore)continue
            mesh.getVertexPosition(i,v).applyMatrix4(inverse).multiplyScalar(1000)
            const {x,y,z}=v
            if(y> -265)continue
            const is=material=>Math.abs(finish.getX(i)-material[0])<1e-5
            if(is(finishes.leather)&&Math.abs(z)>55)bands++
            if(is(finishes.wood)&&(Math.abs(z+105)<.01||Math.abs(z-90)<.01)){
              assert.ok(Math.abs(gap(x,y,z))<.01)
              wood++
            }
            if(distance===4&&is(finishes.skin)&&Math.abs(gap(x,y,z))<1)contact++
          }
          assert.ok(bands>=48&&wood>=12,JSON.stringify({bands,wood,id,distance,ms}))
          if(distance===4)assert.ok(contact>=75,String(contact))
        }
      }
      releaseRig(root)
    }
  })
}
