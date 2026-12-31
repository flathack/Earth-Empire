import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {hunterModel,hunterPose} from '../web/hunter-model.js'
import {wreckModel,wrecks} from '../web/wrecks.js'
import {modelLevel,needsModelRebuild} from '../web/model-key.js'
import {fireEffects} from '../web/fire.js'

const blue=0x4398cc,red=0xd85b3f
const entity={type:'boat',id:7,owner:0,hunter:true,hunterLevel:0}
function meshes(root){
  const list=[]
  root.traverseVisible(node=>{if(node.isMesh)list.push(node)})
  return list
}

test('hunter refits replace the silhouette, not other instances or their paint',()=>{
  let length=0
  for(let n=0;n<3;n++){
    const a=hunterModel(n,blue),b=hunterModel(n,red)
    const parts=meshes(a),other=meshes(b)
    assert.equal(a.children[0].name,'hunter-'+n)
    assert.ok(parts.some((m,i)=>m.material.color.getHex()===blue&&other[i].material.color.getHex()===red))
    for(const [i,m] of parts.entries()){
      assert.equal(m.geometry,other[i].geometry)
      assert.ok(m.castShadow&&m.receiveShadow)
      for(const attr of Object.values(m.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
    }
    const box=new T.Box3().setFromObject(a.children[0])
    assert.ok(box.min.y<-.32&&box.max.y>.35)
    assert.ok(box.max.z>length)
    length=box.max.z
    const boat={...entity,hunterLevel:n}
    assert.equal(modelLevel(boat),n)
    const old={userData:{...boat,level:n}}
    assert.equal(needsModelRebuild(old,boat),false)
    assert.equal(needsModelRebuild(old,{...boat,hunterLevel:(n+1)%3}),true)
    assert.equal(needsModelRebuild(old,{...boat,hunter:false,level:n}),true)
  }
  for(const n of [-1,3,NaN,1.3,undefined])assert.equal(hunterModel(n,blue).children[0].name,'hunter-0')
})

test('a moving hunter leaves a wake and keeps its team stripe at reduced detail',()=>{
  const boat=hunterModel(2,blue),[rig,wake]=boat.children
  const detail=rig.getObjectByName('hunter-detail')
  hunterPose(boat,entity,1,7,false,false)
  const rest=rig.rotation.clone(),scope=detail.children.at(-2).rotation.clone()
  assert.equal(wake.visible,false)
  hunterPose(boat,entity,2,7,false,true)
  assert.ok(!rig.rotation.equals(rest))
  assert.ok(!detail.children.at(-2).rotation.equals(scope))
  assert.equal(wake.visible,true)
  for(const [distance,lite] of [[10,true],[33,false]]){
    hunterPose(boat,entity,4,distance,lite,false)
    assert.equal(meshes(boat).length,2)
    assert.ok(meshes(boat).some(m=>m.material.color.getHex()===blue))
  }
})

test('a direct hit draws foam at the waterline only while both contacts are visible',()=>{
  const boat=hunterModel(1,blue),target=new T.Group(),scene=new T.Scene()
  const traces=fireEffects(scene),nodes=new Map([[7,boat],[9,target]])
  target.position.z=10
  boat.userData.shot={tick:12,target:9}
  traces(nodes,0,14)
  const sprites=scene.children.filter(n=>n.visible)
  assert.ok(sprites.length>1&&sprites.every(s=>s.position.y<0&&s.position.z>0&&s.position.z<=5))
  nodes.delete(9)
  traces(nodes,0,15)
  assert.ok(sprites.every(s=>!s.visible))
  nodes.set(9,target)
  traces(nodes,0,16)
  assert.ok(sprites.every(s=>!s.visible))
})

test('hunter losses settle as steel hulls without live fittings or wake',()=>{
  const scene=new T.Scene(),layer=wrecks(scene)
  for(let level=0;level<3;level++){
    layer.add({id:level+1,x:level,z:0,level,hunter:true})
    const root=scene.children[level]
    assert.equal(root.name,'hunter-wreck-'+level)
    assert.equal(root.children.length,1)
    assert.equal(root.getObjectByName('hunter-detail').visible,false)
    assert.equal(root.userData.draftClass,8+level)
    assert.notEqual(wreckModel(true,level,false,true).name,root.name)
  }
  layer.update(0)
  layer.update(4000)
  assert.ok(scene.children.every(root=>root.children[0].position.y<-.42))
})

test('continental refits and wrecks share metre-scale geometry and launch foam from the bow',()=>{
  for(const [level,bow] of [4.72,4.52,6].entries()){
    const root=hunterModel(level,blue,true)
    const scene=new T.Scene(),target=new T.Group()
    const size=new T.Box3().setFromObject(root.children[0],true).getSize(new T.Vector3())
    assert.ok(Math.abs(size.z-2*bow)<.2)
    assert.equal(needsModelRebuild({userData:{level,type:'boat',hunter:true}},{...entity,hunterLevel:level,ocean:true}),true)
    const layer=wrecks(scene)
    layer.add({id:12,level,x:0,z:0,hunter:true,ocean:true})
    assert.equal(scene.children[0].children[0].scale.z,root.children[0].scale.z)
    const fireScene=new T.Scene()
    const traces=fireEffects(fireScene)
    target.position.z=14
    root.userData.shot={tick:12,target:9}
    traces(new Map([[7,root],[9,target]]),0,12)
    const start=fireScene.children.find(sprite=>sprite.visible)
    assert.ok(Math.abs(start.position.z-bow)<1e-6)
  }
})
