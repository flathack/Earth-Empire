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
