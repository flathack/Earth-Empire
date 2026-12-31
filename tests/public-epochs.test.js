import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {templeModel} from '../web/temple.js'
import {hospitalModel} from '../web/hospital.js'
import {universityModel} from '../web/university.js'
import {footprint} from '../web/construction.js'
import {constructionDepth,cameraPitch} from '../web/camera.js'

function digest(model){
  model.updateMatrixWorld(true)
  let hash=2166136261,meshes=0,vertices=0
  const materials=new Set(),names=[]
  model.traverse(node=>{
    if(!node.isMesh)return
    meshes++
    names.push(node.name)
    materials.add(node.material)
    const p=node.geometry.attributes.position.array
    vertices+=p.length/3
    for(const value of p)hash=Math.imul(hash^Math.round((value+10)*1e4),16777619)>>>0
    const c=node.geometry.attributes.color
    if(c)for(let i=0;i<c.count;i+=Math.max(1,Math.floor(c.count/17)))
      hash=Math.imul(hash^Math.round(c.getX(i)*1e4),16777619)>>>0
  })
  const box=new T.Box3().setFromObject(model)
  return {hash:hash.toString(16),meshes,vertices,materials:materials.size,names:names.join(','),
    maxY:+box.max.y.toFixed(2),minY:+box.min.y.toFixed(2)}
}

const builders={
  temple:{make:templeModel,children:3,root:'temple-clay',radius:footprint({type:'temple'})},
  hospital:{make:hospitalModel,children:3,root:'hospital-wood',radius:footprint({type:'hospital'})},
  university:{make:universityModel,children:7,root:'stone',radius:footprint({type:'university'})},
}

for(const [type,{make,children,root,radius}] of Object.entries(builders)){
  test(type+' has four distinct epoch styles with finite grounded geometry',()=>{
    const team=0x4398cc
    const models=[3,6,9,12].map(epoch=>make(team,epoch))
    const signatures=models.map(digest)
    assert.equal(new Set(signatures.map(row=>row.hash)).size,4,type)
    assert.ok(signatures.every(row=>row.vertices>1000&&row.meshes===children),type)
    assert.ok(signatures.every(row=>row.meshes===children&&row.materials>=1),type)
    assert.ok(signatures.every(row=>row.minY>=-.2&&row.minY<=0&&row.maxY>2.3),type)
    assert.ok(new Set(signatures.map(row=>row.maxY)).size>=3,type+' silhouettes')
    for(const model of models){
      assert.ok(model.isGroup)
      assert.equal(model.children.length,children)
      assert.ok(model.getObjectByName(root))
      let max=0
      model.traverse(node=>{
        if(!node.isMesh)return
        assert.equal(node.castShadow,true)
        assert.equal(node.receiveShadow,true)
        const {position,normal}=node.geometry.attributes
        assert.ok(normal.array.every(Number.isFinite))
        for(let i=0;i<position.count;i++){
          max=Math.max(max,Math.hypot(position.getX(i),position.getZ(i)))
          assert.ok(Number.isFinite(position.getX(i))&&Number.isFinite(position.getY(i))&&Number.isFinite(position.getZ(i)))
        }
      })
      assert.ok(max<=radius+.001,type+' radius '+max)
    }
    assert.deepEqual(digest(make(team,4)),digest(make(team,5)))
    assert.deepEqual(digest(make(team,15)),digest(make(team,12)))
  })
}

test('public building epoch styles keep team colour and cache isolation',()=>{
  for(const [type,{make}] of Object.entries(builders)){
    for(const epoch of [3,6,9,12]){
      const blue=make(0x4398cc,epoch),red=make(0xc54d32,epoch),copy=make(0x4398cc,epoch)
      assert.notEqual(blue,red)
      assert.notEqual(blue,copy)
      if(type==='university'){
        assert.equal(blue.getObjectByName('cloth').material.color.getHex(),0x4398cc)
        assert.equal(red.getObjectByName('cloth').material.color.getHex(),0xc54d32)
        assert.equal(blue.getObjectByName('stone').geometry,red.getObjectByName('stone').geometry)
        assert.equal(blue.getObjectByName('stone').geometry,copy.getObjectByName('stone').geometry)
      }else{
        const color=model=>{let hash=2166136261;model.traverse(part=>{if(!part.isMesh)return;const values=part.geometry.attributes.color?.array??[];for(let i=0;i<values.length;i+=Math.max(1,Math.floor(values.length/97)))hash=Math.imul(hash^Math.round(values[i]*1e4),16777619)>>>0});return hash}
        assert.notEqual(color(blue),color(red),type+' '+epoch)
      }
    }
  }
})

test('university keeps construction phases and team cloth in each style',()=>{
  for(const epoch of [3,6,9,12]){
    const model=universityModel(0x4398cc,epoch)
    const phases=new Set(model.children.map(mesh=>mesh.userData.phase))
    assert.deepEqual([...phases].sort(),[0,1,2])
    assert.ok(model.children.every(mesh=>mesh.name&&mesh.geometry.attributes.position.count>0))
    assert.equal(model.getObjectByName('cloth').material.color.getHex(),0x4398cc)
  }
})

for(const [type,floor,doorZ] of [['hospital',.26,-.91],['temple',.45,.97]]){
  test(type+' has adult headroom from the steps to the door in all four styles',()=>{
    for(const epoch of [3,6,9,12]){
      const model=builders[type].make(0x4398cc,epoch)
      model.updateMatrixWorld(true)
      const bounds=new T.Box3().setFromObject(model,true)
      assert.ok(bounds.max.y<=constructionDepth(type))
      const pitch=cameraPitch({x:0,z:0},11,0,1,[{type,x:0,z:7}])
      assert.ok(Math.tan(pitch)*5>bounds.max.y)
      // Shoot along the aisle. Posts, headers and hanging cloth must not
      // obstruct an adult before the panels, fittings or door handles.
      for(let i=-5;i<=5;i++)for(let j=0;j<=21;j++){
        const origin=new T.Vector3(i*.09,floor+.025+j*.1,2.1)
        const ray=new T.Raycaster(origin,new T.Vector3(0,0,-1))
        const hit=ray.intersectObject(model)[0]
        assert.equal(hit?.object.name,type+'-wood')
        assert.ok(Math.abs(hit.point.z-doorZ)<.08,JSON.stringify(hit.point))
      }
      if(type==='hospital')for(const side of [-1,1]){
        for(const x of [-.31,0,.31])for(let i=0;i<=19;i++){
          const ray=new T.Raycaster(new T.Vector3(side*.915+x,1.1,-.87+i*.1),new T.Vector3(0,-1,0))
          const hit=ray.intersectObject(model)[0]
          assert.equal(hit?.object.name,'hospital-reed')
          assert.ok(hit.point.y>.8&&hit.point.y<.91)
        }
      }
    }
  })
}

test('university stairs lead to an adult-sized doorway under the portico',()=>{
  for(const epoch of [3,6,9,12]){
    const hall=universityModel(0x4398cc,epoch)
    hall.updateMatrixWorld(true)
    const bounds=new T.Box3().setFromObject(hall,true)
    const pitch=cameraPitch({x:0,z:0},11,0,1,[{type:'university',x:0,z:7}])
    assert.ok(Math.tan(pitch)*5>bounds.max.y)
    assert.ok(Math.abs(hall.userData.roofBase-3.226)<.001)
    for(const x of [-.45,-.21,.21,.45]){
      for(const [z,y] of [[1.74,.12],[1.46,.24],[1.18,.36],[.81,.36],[.38,.36]]){
        const down=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0))
        const floor=down.intersectObject(hall)[0]
        assert.ok(Math.abs(floor.point.y-y)<.001)
      }
      for(let j=0;j<=21;j++){
        const ray=new T.Raycaster(new T.Vector3(x,.37+j*.1,2),new T.Vector3(0,0,-1))
        const hit=ray.intersectObject(hall)[0]
        assert.ok(['oak','bronze'].includes(hit?.object.name))
        assert.ok(hit.point.z>.1&&hit.point.z<.15)
      }
    }
  }
})
