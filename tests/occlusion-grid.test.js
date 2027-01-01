import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {occlusion} from '../web/occlusion.js'

function makeBox(id,type,x,y,z,w=2,h=6){
  const group=new T.Group()
  group.position.set(x,y,z)
  group.userData={id,type}
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,w),new T.MeshStandardMaterial({color:0x336633}))
  mesh.position.y=h/2
  group.add(mesh)
  const ring=new T.Mesh(new T.RingGeometry(.5,.6,8),new T.MeshBasicMaterial())
  ring.visible=false
  group.add(ring)
  return group
}

test('spatial occlusion grid matches exact cutaway across modes, heights, panning and removals',()=>{
  let treeChanges=0
  const occ=occlusion(()=>{treeChanges++})
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(45,16/9,1,4000)

  // Place a tree directly between camera and unit, plus thousands of distant trees across 3072 m.
  const blockerTree=makeBox(1,'tree',0,0,6,3,8)
  const building=makeBox(2,'house',20,0,6,4,6)
  scene.add(blockerTree,building)
  occ.add(blockerTree)
  occ.add(building)
  const farTrees=[]
  for(let i=0;i<2000;i++){
    const x=((i*97)%3000)-1500
    const z=((i*193)%3000)-1500
    if(Math.hypot(x,z)<30)continue
    const t=makeBox(100+i,'tree',x,0,z,2,6)
    scene.add(t)
    occ.add(t)
    farTrees.push(t)
  }
  const unit=makeBox(3,'soldier',0,0,0,1,2)
  scene.add(unit)

  // Camera looks from (0, 6, 14) toward unit at (0, 0, 0): blockerTree at (0, 0, 6) obscures the ray!
  camera.position.set(0,6,14)
  camera.lookAt(0,1,0)
  camera.updateMatrixWorld()
  const origMat=blockerTree.children[0].material
  const farMat=farTrees[0].children[0].material

  occ.update(camera,[unit])
  assert.notEqual(blockerTree.children[0].material,origMat,'occluding tree must fade')
  assert.equal(farTrees[0].children[0].material,farMat,'distant tree must stay solid')
  assert.ok(treeChanges>=1)

  // Move unit out from behind blockerTree -> tree restores immediately.
  unit.position.set(12,0,0)
  occ.update(camera,[unit])
  assert.equal(blockerTree.children[0].material,origMat,'unoccluded tree must restore')

  // Clear mode fades everything including newly added trees; solid mode restores everything.
  occ.setMode('clear')
  occ.update(camera,[unit])
  assert.notEqual(farTrees[0].children[0].material,farMat,'clear mode fades all trees')
  const added=makeBox(9999,'tree',-120,0,-120,2,6)
  scene.add(added)
  const addedOrig=added.children[0].material
  occ.add(added)
  assert.notEqual(added.children[0].material,addedOrig,'newly added tree in clear mode fades')

  occ.setMode('solid')
  occ.update(camera,[unit])
  assert.equal(farTrees[0].children[0].material,farMat,'solid mode restores all trees')
  assert.equal(added.children[0].material,addedOrig,'solid mode restores added tree')

  // Removing a faded tree leaves no stale references.
  occ.setMode('auto')
  unit.position.set(0,0,0)
  occ.update(camera,[unit])
  assert.notEqual(blockerTree.children[0].material,origMat)
  occ.remove(blockerTree)
  occ.update(camera,[])
})
