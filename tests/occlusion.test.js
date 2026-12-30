import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {occlusion} from '../web/occlusion.js'

test('only intervening trees fade, sharing paint preserves fog and selection respects terrain',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,80)
  camera.position.set(0,1.05,10)
  const sight=occlusion(),nodes=new Map(),paint=new T.MeshBasicMaterial()
  paint.onBeforeCompile=shader=>{shader.uniforms.fogGrid=true}
  function add(id,type,z){
    const node=new T.Group()
    node.position.z=z
    node.userData={id,type}
    const mesh=new T.Mesh(new T.BoxGeometry(1,3,1),paint)
    mesh.position.y=1.5
    node.add(mesh,new T.Group())
    scene.add(node)
    nodes.set(id,node)
    if(type==='tree')sight.add(node)
    return mesh
  }
  const front=add(1,'tree',4),back=add(2,'tree',-4),unit=add(3,'soldier',0)
  const hits=[{object:front,distance:6},{object:unit,distance:10}]
  sight.update(camera,nodes)
  assert.notEqual(front.material,paint)
  assert.equal(back.material,paint)
  assert.equal(unit.material,paint)
  const shader={uniforms:{},fragmentShader:'void main() {}'}
  front.material.onBeforeCompile(shader)
  assert.ok(shader.uniforms.fogGrid)
  assert.match(shader.fragmentShader,/discard/)
  assert.equal(sight.pick(hits,9),front.parent)
  assert.equal(sight.pick(hits,11),unit.parent)
  sight.setMode('solid')
  sight.update(camera,nodes)
  assert.equal(sight.pick(hits,11),front.parent)
  assert.equal(front.material,paint)
  sight.setMode('clear')
  sight.update(camera,nodes)
  assert.notEqual(back.material,paint)
  sight.setMode('auto')
  scene.remove(unit.parent)
  nodes.delete(3)
  sight.update(camera,nodes)
  assert.equal(front.material,paint)
  assert.equal(back.material,paint)
})

test('automatic cutaways follow the projected unit and respect depth, resize and visibility',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,80)
  camera.position.set(0,1.05,10)
  const sight=occlusion(),roof=new T.Group(),unit=new T.Group()
  roof.userData={id:1,type:'town'}
  unit.userData={id:2,type:'villager'}
  const paint=new T.MeshBasicMaterial()
  const slab=new T.Mesh(new T.BoxGeometry(8,3,1),paint)
  roof.add(slab,new T.Group())
  roof.position.set(0,1.5,4)
  scene.add(roof,unit)
  sight.add(roof)
  const nodes=new Map([[1,roof],[2,unit]])
  const refresh=()=>sight.update(camera,nodes,{getDrawingBufferSize:s=>s.set(1248,702)})
  const pick=(x,z=4)=>sight.pick([
    {object:slab,point:new T.Vector3(x,1.05,z),distance:6},
    {object:unit,distance:10}
  ],20)
  refresh()
  const shader={uniforms:{},fragmentShader:'void main() {}'}
  slab.material.onBeforeCompile(shader)
  assert.deepEqual(shader.uniforms.cutawayScreen.value.toArray(),[1248,702])
  assert.equal(pick(0),unit)
  assert.equal(pick(1.2),roof)
  assert.equal(pick(0,-1),roof)
  unit.position.x=2
  refresh()
  assert.equal(pick(0),roof)
  assert.equal(pick(1.2),unit)
  sight.setMode('clear')
  refresh()
  assert.equal(shader.uniforms.cutawayAll.value,true)
  assert.equal(pick(0),unit)
  sight.setMode('auto')
  unit.visible=false
  refresh()
  assert.equal(shader.uniforms.cutawayAll.value,false)
  assert.equal(slab.material,paint)
})
