import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {resourceCells} from '../web/resource-cells.js'
import {fixResourcePose,forestCrowd} from '../web/mount-crowd.js'
import {treeCrown} from '../web/crown.js'
import {treeWood,treeDetail} from '../web/tree-model.js'

function eye(x){
  const camera=new T.OrthographicCamera(-4,4,4,-4,.1,50)
  camera.position.set(x,2,20)
  camera.updateMatrixWorld()
  return camera
}
function setup(){
  const scene=new T.Scene(),cells=resourceCells(scene)
  const rock=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
  rock.name='outcrop'
  function add(x,tree=false){
    const root=new T.Group()
    root.userData.type=tree?'tree':'gold'
    if(tree){
      const {canopy,tips}=treeCrown(3)
      root.add(canopy,treeWood(3,tips))
    }else root.add(rock.clone())
    const ring=new T.Mesh(new T.RingGeometry(1,2))
    ring.visible=false
    root.add(ring)
    root.position.x=x
    scene.add(root)
    fixResourcePose(root)
    cells.add(root)
    return root
  }
  return {scene,cells,add}
}

test('mirror, camera and offscreen shadow casters use their own frusta',()=>{
  const {scene,cells,add}=setup()
  const main=add(-65),mirror=add(42),caster=add(120),remote=add(201)
  const sun=new T.DirectionalLight()
  sun.position.set(120,1,20)
  sun.target.position.set(120,1,0)
  scene.add(sun,sun.target)
  scene.updateMatrixWorld()
  const visible=()=>[main,mirror,caster,remote].map(n=>n.parent.visible)
  cells.prepare(eye(42))
  assert.deepEqual(visible(),[false,true,false,false])
  cells.prepare(eye(-65),sun)
  assert.deepEqual(visible(),[true,false,true,false])
  cells.restore()
  assert.ok(visible().every(Boolean))
  assert.equal(caster.children.at(-1).visible,false)
  assert.equal(caster.children[0].matrixWorld.elements[12],120)
})

test('fixed selection ring and both tree levels survive cell boundaries and zoom hysteresis',()=>{
  const {cells,add}=setup()
  const tree=add(32,true),reference=add(160,true)
  const position=new T.Vector3()
  for(const distance of [200,56,60,64,5,21,24,128,50]){
    position.set(32,0,distance)
    cells.detail(position,false)
    treeDetail(reference,distance,false)
    for(const i of [0,1])assert.equal(tree.children[i].geometry.attributes.position.count,
      reference.children[i].geometry.attributes.position.count)
  }
  const rock=add(300)
  cells.prepare(eye(305.5))
  assert.equal(rock.parent.visible,true)
})

test('batching, harvest, reappearance and removal preserve the identity parent',()=>{
  const {scene,cells,add}=setup(),crowd=forestCrowd(scene)
  const roots=[1,2,3,4].map(x=>add(x))
  const cell=roots[0].parent
  cells.prepare(eye(2))
  crowd.prepare(roots,eye(2))
  assert.equal(scene.getObjectByName('mineral-outcrop').count,4)
  crowd.restore()
  for(const root of roots){
    assert.ok(root.children[0].visible)
    cells.remove(root)
    assert.equal(root.parent,null)
  }
  assert.equal(cell.parent,null)
  const replacement=add(1)
  assert.notEqual(replacement.parent,cell)
  cells.prepare(eye(120))
  assert.equal(replacement.parent.visible,false)
})

test('fixed batches survive stationary frames and refresh after camera and snapshot changes',()=>{
  const {scene,cells,add}=setup(),crowd=forestCrowd(scene,true)
  const roots=[1,2,3,4,5].map(x=>add(x))
  const camera=eye(3)
  function frame(eye,count){
    cells.prepare(eye)
    crowd.prepare(roots,eye)
    const batch=scene.getObjectByName('mineral-outcrop')
    assert.equal(batch?.count,count)
    if(batch)assert.ok(batch.visible)
    assert.equal(roots.filter(n=>!n.children[0].visible).length,count??0)
    crowd.restore()
    cells.restore()
    assert.ok(roots.every(n=>n.children[0].visible))
    if(batch)assert.equal(batch.visible,false)
  }
  frame(camera,5)
  roots[0].children[1].visible=true
  frame(camera,5)
  assert.ok(roots[0].children[1].visible)
  roots[0].children[0].material=new T.MeshStandardMaterial()
  crowd.invalidate()
  frame(camera,4)
  frame(camera,4)
  frame(eye(90),undefined)
  frame(camera,4)
  cells.remove(roots.pop())
  crowd.invalidate()
  frame(camera,undefined)
})

test('panning from a contained cell to its edge restores per-part culling',()=>{
  const {scene,cells,add}=setup(),crowd=forestCrowd(scene)
  const roots=[1,2,3,4,5,6,7,8].map(x=>add(x))
  const camera=eye(4)
  camera.zoom=.4
  camera.updateProjectionMatrix()
  function frame(expected){
    cells.prepare(camera)
    crowd.prepare(roots,camera)
    assert.equal(scene.getObjectByName('mineral-outcrop')?.count,expected)
    assert.equal(roots.filter(n=>!n.children[0].visible).length,expected??0)
    crowd.restore()
    cells.restore()
  }
  frame(8)
  camera.zoom=1
  camera.updateProjectionMatrix()
  for(const [x,count] of [[0,4],[9,4],[11,undefined],[4,8]]){
    camera.position.x=x
    camera.updateMatrixWorld()
    frame(count)
  }
})

test('stationary traversal skips only fully batched cells and restores them for picking',()=>{
  const {scene,cells,add}=setup(),crowd=forestCrowd(scene,true)
  const roots=[1,2,3,4,5].map(x=>add(x))
  const camera=eye(3),cell=roots[0].parent
  function frame(skip,count){
    cells.prepare(camera)
    crowd.prepare(roots,camera)
    assert.equal(cell.visible,!skip)
    assert.equal(scene.getObjectByName('mineral-outcrop')?.count,count)
    if(!skip)assert.equal(roots.filter(n=>!n.children[0].visible).length,count??0)
    crowd.restore()
    assert.ok(cell.visible)
    assert.ok(roots.every(n=>n.children[0].visible))
    cells.restore()
  }
  frame(false,5)
  frame(false,5)
  frame(true,5)
  frame(true,5)
  const ring=roots[0].children.at(-1)
  ring.visible=true
  crowd.invalidate()
  for(let i=0;i<4;i++)frame(false,5)
  assert.ok(ring.visible)
  ring.visible=false
  crowd.invalidate()
  camera.position.x=0
  camera.updateMatrixWorld()
  // The fifth rock lies outside the camera, but can still cast a shadow.
  for(let i=0;i<4;i++)frame(false,4)
  camera.position.x=3
  camera.updateMatrixWorld()
  frame(false,5)
  frame(false,5)
  frame(true,5)
  cells.remove(roots.pop())
  crowd.invalidate()
  frame(false,4)
})

test('large overview reuses world transforms across pans, selection, harvest and zoom',()=>{
  const {scene,cells,add}=setup(),crowd=forestCrowd(scene,true)
  const roots=Array.from({length:1025},(_,i)=>add(i))
  const camera=new T.OrthographicCamera(-32,32,32,-32,.1,500)
  camera.up.set(0,0,-1)
  function frame(x,y=220){
    camera.position.set(x,y,0)
    camera.lookAt(x,0,0)
    camera.updateMatrixWorld()
    cells.prepare(camera)
    crowd.prepare(roots,camera)
    const batch=scene.getObjectByName('mineral-outcrop')
    const positions=Array.from({length:batch.count},(_,i)=>batch.instanceMatrix.array[i*16+12])
    assert.deepEqual(positions,roots.filter(n=>Math.abs(n.position.x-x)<=32).map(n=>n.position.x))
    for(const n of roots)if(n.children[1].visible)assert.ok(n.parent.visible)
    crowd.restore()
    cells.restore()
    assert.ok(roots.every(n=>n.parent.visible&&n.children[0].visible))
    return batch
  }
  const first=frame(48)
  const version=first.instanceMatrix.version
  assert.equal(frame(48).instanceMatrix.version,version)
  assert.equal(frame(724),first)
  assert.ok(first.instanceMatrix.version>version)
  roots[720].children[1].visible=true
  crowd.invalidate()
  assert.notEqual(frame(724),first)
  cells.remove(roots.splice(716,1)[0])
  crowd.invalidate()
  const changed=frame(724)
  assert.notEqual(frame(724,50),changed)
  assert.equal(scene.children.filter(n=>n.name==='mineral-outcrop').length,1)
})
