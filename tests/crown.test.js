import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {treeCrown} from '../web/crown.js'
import {treeWood,treeDetail} from '../web/tree-model.js'
import {forestCrowd} from '../web/mount-crowd.js'

test('crown LOD retains its cutaway material and only changes the local clone',()=>{
  const {canopy,tips}=treeCrown(1)
  const tree=new T.Group()
  tree.add(canopy,treeWood(1,tips))
  const other=tree.clone()
  const far=canopy.geometry
  const paint=canopy.material.clone()
  canopy.material=paint
  treeDetail(tree,57,false)
  const near=canopy.geometry
  assert.notEqual(far,near)
  assert.equal(other.children[0].geometry,far)
  treeDetail(tree,60,false)
  assert.equal(canopy.geometry,near)
  treeDetail(tree,64,false)
  assert.equal(canopy.geometry,far)
  treeDetail(tree,35,true)
  assert.equal(canopy.geometry,far)
  treeDetail(tree,27,true)
  assert.equal(canopy.geometry,near)
  assert.equal(canopy.material,paint)
})

test('all seven crowns curve around their branch tips and share the Rust leaf texture',()=>{
  const shared=treeCrown(0).canopy.material.map
  assert.equal(shared.image.data.length,256*256*4)
  const forms=new Set()
  for(let id=0;id<7;id++){
    const {canopy,tips}=treeCrown(id)
    assert.equal(tips.length,24)
    forms.add(JSON.stringify(tips))
    assert.ok(canopy.receiveShadow&&canopy.castShadow)
    assert.equal(canopy.material.map,shared)
    assert.equal(canopy.material.side,T.DoubleSide)
    for(const distance of [120,15]){
      treeDetail(canopy,distance,false)
      const geo=canopy.geometry
      const {normal,position}=geo.attributes
      assert.equal(geo.index.count/3,distance===120?192:768)
      assert.ok(geo.index.array.every(i=>i<position.count))
      for(let i=0;i<position.count;i+=9){
        const p=j=>new T.Vector3().fromBufferAttribute(position,i+j)
        const plane=new T.Plane().setFromCoplanarPoints(p(1),p(3),p(5))
        assert.ok(Math.abs(plane.distanceToPoint(p(0)))>.2)
        assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5)
      }
    }
  }
  assert.equal(forms.size,7)
})

test('each climate shares its own leaf map and maintains a distinct silhouette at both distances',()=>{
  const maps=[0,1,2].map(c=>treeCrown(0,c).canopy.material.map)
  assert.equal(new Set(maps).size,3)
  for(const climate of [1,2]){
    assert.notDeepEqual(maps[climate].image.data,maps[0].image.data)
    for(let id=0;id<7;id++){
      const {canopy,tips}=treeCrown(id,climate)
      assert.equal(canopy.material.map,maps[climate])
      const tree=new T.Group()
      tree.add(canopy,treeWood(id,tips,climate))
      for(const distance of [120,8]){
        treeDetail(tree,distance,false)
        const g=canopy.geometry
        assert.equal(g.userData.climate,climate)
        assert.equal(g.index.count/3,distance===120?192:768)
        for(const mesh of tree.children){
          for(const attribute of Object.values(mesh.geometry.attributes))
            assert.ok(attribute.array.every(Number.isFinite))
        }
        g.computeBoundingBox()
        const size=g.boundingBox.getSize(new T.Vector3())
        const ratio=size.y/Math.max(size.x,size.z)
        assert.ok(climate===1?ratio>.68:ratio<.45,[climate,id,distance,ratio].join(' '))
      }
    }
  }
})

test('forest draws only visible matching parts and restores picking, shadow casters and rings',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,360)
  camera.position.set(0,4,100)
  camera.lookAt(0,4,0)
  camera.updateMatrixWorld()
  const crowd=forestCrowd(scene)
  const {canopy,tips}=treeCrown(2,1)
  const source=new T.Group()
  source.add(canopy,treeWood(2,tips,1),new T.Mesh())
  const trees=Array.from({length:10},(_,i)=>{
    const node=source.clone()
    node.position.x=i===9?180:i-4
    scene.add(node)
    return node
  })
  trees[4].children[0].material=canopy.material.clone()
  trees[5].children[1].visible=false
  trees[6].visible=false
  trees[7].removeFromParent()
  treeDetail(trees[8],10,false)
  scene.updateMatrixWorld()
  crowd.prepare(trees,camera)
  const batches=()=>scene.children.filter(n=>n.isInstancedMesh)
  assert.equal(batches().length,2)
  for(const mesh of batches()){
    assert.equal(mesh.count,5)
    assert.ok(mesh.castShadow&&mesh.receiveShadow&&mesh.visible)
    const matrix=new T.Matrix4()
    const xs=Array.from({length:mesh.count},(_,i)=>{
      mesh.getMatrixAt(i,matrix)
      return matrix.elements[12]
    })
    assert.deepEqual(xs,[-4,-3,-2,-1,mesh.name==='forest-crown'?1:0])
  }
  assert.ok(trees.every(n=>n.children[2].visible))
  assert.equal(trees[4].children[0].visible,true)
  assert.equal(trees[9].children[0].visible,true)
  assert.equal(trees[0].children[0].visible,false)
  crowd.restore()
  assert.ok(batches().every(n=>!n.visible))
  assert.ok(trees.every(n=>n.children[0].visible))
  assert.equal(trees[5].children[1].visible,false)
  crowd.prepare([],camera)
  assert.equal(batches().length,0)
})

test('the cutaway broad phase encloses every tree variant at both detail levels',()=>{
  for(const climate of [0,1,2])for(let id=0;id<7;id++){
    const {canopy,tips}=treeCrown(id,climate)
    const tree=new T.Group()
    tree.add(canopy,treeWood(id,tips,climate))
    for(const range of [10,100]){
      treeDetail(tree,range,false)
      const bounds=new T.Box3().setFromObject(tree)
      assert.ok(bounds.getBoundingSphere(new T.Sphere()).radius+bounds.getCenter(new T.Vector3()).length()<=10)
    }
  }
})
