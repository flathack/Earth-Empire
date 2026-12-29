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
