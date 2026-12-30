import {forestCrowd,fixResourcePose} from '../web/mount-crowd.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3, Raycaster, Vector3, Scene, PerspectiveCamera, Group} from 'three'
import {outcrop} from '../web/outcrops.js'

test('all mineral variants stay grounded, selectable and within the original footprint',()=>{
  const geometries=new Set()
  for(let id=0;id<4;id++){
    const root=outcrop('stone',id)
    const [mesh]=root.children
    assert.equal(root.children.length,1)
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    geometries.add(mesh.geometry)
    const box=new Box3().setFromObject(root)
    assert.ok(box.min.y<0 && box.max.y>1.2 && box.max.y<1.8)
    const hit=new Raycaster(new Vector3(0,5,0),new Vector3(0,-1,0)).intersectObject(root)
    assert.ok(hit.length && hit[0].point.y>.6)
    const {position,normal,uv}=mesh.geometry.attributes
    assert.ok(position.count/3<2400)
    assert.ok(uv.array.every(Number.isFinite))
    for(let i=0;i<position.count;i++){
      assert.ok(Math.hypot(position.getX(i),position.getZ(i))<2.15)
      assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5)
    }
  }
  assert.equal(geometries.size,4)
})

test('outcrops share immutable resources, and ore has variable metallic seams',()=>{
  const gold=outcrop('gold',3),other=outcrop('gold',7)
  const stone=outcrop('stone',3),iron=outcrop('iron',3)
  gold.position.set(12,0,9)
  assert.equal(other.position.length(),0)
  assert.notEqual(gold.children[0],other.children[0])
  assert.equal(gold.children[0].geometry,stone.children[0].geometry)
  assert.equal(gold.children[0].material,other.children[0].material)
  const metals=[]
  for(const node of [stone,iron,gold]){
    const {material}=node.children[0]
    assert.ok(material.isMeshStandardMaterial && material.normalMap && material.map)
    assert.equal(material.metalnessMap,material.roughnessMap)
    const bytes=material.metalnessMap.image.data
    const values=bytes.filter((_,i)=>i%4===2)
    assert.ok(values.includes(0))
    metals.push(values.reduce((peak,v)=>Math.max(peak,v),0))
  }
  assert.ok(metals[0]===0 && metals[1]>0 && metals[2]>metals[1])
  assert.throws(()=>outcrop('tree'),RangeError)
})

test('fixed deposits keep picking, selection and separate materials through batching and removal',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(50,1,.1,300)
  camera.position.set(0,0,100)
  camera.updateMatrixWorld()
  const crowd=forestCrowd(scene)
  const nodes=Array.from({length:15},(_,i)=>{
    const node=outcrop(['gold','stone','iron'][i%3],0)
    node.position.set(3*i-21,.18*i,-2)
    node.add(new Group())
    scene.add(node)
    fixResourcePose(node)
    return node
  })
  const batches=()=>scene.children.filter(n=>n.name==='mineral-outcrop')
  const [stone]=nodes[1].children
  const mark=nodes[1].children[1]
  const ray=new Raycaster(new Vector3(-18,10,-2),new Vector3(0,-1,0))
  assert.ok(ray.intersectObject(stone).length)
  scene.updateMatrixWorld(true)
  crowd.prepare(nodes,camera)
  assert.equal(new Set(batches().map(n=>n.material)).size,3)
  assert.ok(batches().every(n=>n.count===5))
  assert.equal(stone.visible,false)
  assert.equal(mark.visible,true)
  crowd.restore()
  assert.equal(stone.visible,true)
  assert.ok(ray.intersectObject(stone).length)
  const versions=batches().map(n=>n.instanceMatrix.version)
  crowd.prepare(nodes,camera)
  assert.deepEqual(batches().map(n=>n.instanceMatrix.version),versions)
  crowd.restore()
  const reversed=[...nodes].reverse()
  crowd.prepare(reversed,camera)
  assert.ok(batches().every((n,i)=>n.instanceMatrix.version===versions[i]+1))
  crowd.restore()
  nodes[0].removeFromParent()
  nodes[3].visible=false
  mark.visible=false
  crowd.prepare(nodes,camera)
  assert.equal(batches().length,2)
  assert.ok(nodes[6].children[0].visible)
  crowd.restore()
  assert.equal(mark.visible,false)
})
