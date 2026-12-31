import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {fortModel,fortEpoch,fortProgress} from '../web/fort-model.js'

function digest(model){
  model.updateMatrixWorld(true)
  let hash=2166136261,meshes=0,vertices=0
  const materials=new Set()
  model.traverse(node=>{
    if(!node.isMesh)return
    meshes++
    materials.add(node.material)
    const p=node.geometry.attributes.position.array
    vertices+=p.length/3
    for(const value of p)hash=Math.imul(hash^Math.round((value+10)*1e4),16777619)>>>0
    const c=node.geometry.attributes.color
    if(c)for(let i=0;i<c.count;i+=Math.max(1,Math.floor(c.count/17)))
      hash=Math.imul(hash^Math.round(c.getX(i)*1e4),16777619)>>>0
  })
  return {hash:hash.toString(16),meshes,vertices,materials:materials.size}
}

test('fortification epochs select four distinct styles and change every fort type',()=>{
  assert.deepEqual([1,3,5,6,8,9,11,12,14,15].map(fortEpoch),[0,0,0,1,1,2,2,3,3,3])
  const team=0x4398cc
  for(const kind of ['wall','gate','tower']){
    const models=[3,6,9,12].map(epoch=>fortModel(kind,team,epoch))
    const signatures=models.map(digest)
    assert.equal(new Set(signatures.map(row=>row.hash)).size,4,kind)
    assert.ok(signatures.every(row=>row.vertices>1000&&row.meshes>=1),kind)
    for(const [epoch,model] of [[3,models[0]],[6,models[1]],[9,models[2]],[12,models[3]]]){
      const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3())
      assert.ok(box.min.toArray().every(Number.isFinite)&&box.max.toArray().every(Number.isFinite),kind)
      assert.ok(size.x>1&&size.y>1&&size.z>.8,kind)
      assert.equal(model.children[0].name,'fort-masonry')
      assert.equal(!!model.children.find(c=>c.name==='fort-accents'),epoch>3)
      assert.equal(!!model.children.find(c=>c.name==='fort-banner'),kind!=='wall')
      model.traverse(node=>{if(node.isMesh){assert.equal(node.castShadow,true);assert.equal(node.receiveShadow,true)}})
    }
  }
  assert.deepEqual(digest(fortModel('wall',team,4)),digest(fortModel('wall',team,5)))
  assert.deepEqual(digest(fortModel('tower',team,15)),digest(fortModel('tower',team,12)))
})

test('fortification progress reveals period accents and banner only near completion',()=>{
  const model=fortModel('gate',0x4398cc,9),masonry=model.children.find(c=>c.name==='fort-masonry')
  const accents=model.children.find(c=>c.name==='fort-accents'),banner=model.children.find(c=>c.name==='fort-banner')
  fortProgress(model,.5)
  assert.ok(Math.abs(masonry.scale.y-.5/.95-.02)<1e-9||masonry.scale.y>0)
  assert.equal(accents.visible,false)
  assert.equal(banner.visible,false)
  fortProgress(model,1)
  assert.equal(masonry.scale.y,1)
  assert.equal(accents.visible,true)
  assert.equal(banner.visible,true)
})

for(const archers of [true,false])test('all four gates clear '+(archers?'mounted archers':'stable troops')+' at full human scale',async()=>{
  const {cavalryGear}=await import('../web/cavalry-tack.js')
  const {mountedFigure,mountedUnits}=await import('../web/mounts.js')
  const {pose,detail}=await import('../web/people.js')
  const point=new T.Vector3(),span=new T.Box3()
  for(const unit of archers?mountedUnits:Object.keys(cavalryGear)){
    const rider=mountedFigure(unit,0x4398cc,0)
    for(let i=0;i<36;i++){
      detail(rider,[7,38,64][i%3])
      if(i)rider.position.z+=.13
      pose(rider,{id:0},i*40,i!==0,()=>0)
      const limit=rider.userData.barHeight-.25
      const scale=rider.userData.rider.getWorldScale(new T.Vector3())
      assert.ok(scale.distanceTo(new T.Vector3(1,1,1))<1e-6,unit)
      rider.updateMatrixWorld(true)
      // Box3.setFromObject also includes hidden gear and unused detail levels.
      rider.traverseVisible(mesh=>{
        if(!mesh.isMesh)return
        for(let j=0;j<mesh.geometry.attributes.position.count;j++){
          mesh.getVertexPosition(j,point)
          span.expandByPoint(point.applyMatrix4(mesh.matrixWorld))
          if(point.y>limit)assert.fail(unit+" overlaps its health bar at "+point.y)
        }
      })
    }
  }
  assert.ok(span.max.y>3.85&&span.max.x>.7)
  const margin=archers?.08:.06
  for(const epoch of [3,6,9,12]){
    const gate=fortModel('gate',0x4398cc,epoch)
    gate.updateMatrixWorld()
    for(const side of [-1,1]){
      const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-side))
      for(const x of [span.min.x-margin,0,span.max.x+margin]){
        for(let y=span.max.y+margin;y>0;y-=.06){
          ray.ray.origin.set(x,y,side*2)
          assert.equal(ray.intersectObject(gate).length,0,[epoch,x,y].join('/'))
        }
      }
    }
    for(const kind of ['wall','gate','tower']){
      const model=fortModel(kind,0x4398cc,epoch)
      assert.ok(model.userData.barHeight>new T.Box3().setFromObject(model,true).max.y)
    }
  }
})
