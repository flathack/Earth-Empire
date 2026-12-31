import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {navalYardModel} from '../web/naval-yard.js'
import {dockPose} from '../web/fishing.js'
import {hasDamageSmoke} from '../web/damage-fx.js'
import {ruinModel} from '../web/ruins.js'
import {epochModelTypes} from '../web/epoch-style.js'

test('naval yard batches, normals and finite industrial and modern meshes',()=>{
  const counts=new Set()
  for(const epoch of [10,11,12,13,14,15]){
    const node=navalYardModel(0x4398cc,epoch)
    let batches=0,triangles=0
    const textures=new Set()
    node.traverse(mesh=>{
      if(!mesh.isMesh)return
      batches++
      assert.ok(mesh.castShadow&&mesh.receiveShadow&&mesh.material.isMeshStandardMaterial)
      if(mesh.material.map&&mesh.material.normalMap)textures.add(mesh.material.normalMap)
      const {position,normal,color,uv}=mesh.geometry.attributes
      triangles+=position.count/3
      for(const field of [position,normal,color,uv]){
        assert.equal(field.count,position.count)
        assert.ok(field.array.every(Number.isFinite))
      }
    })
    counts.add(triangles)
    assert.ok(triangles<5000&&batches<=10)
    assert.ok(textures.size>=3)
    const bounds=new Box3().setFromObject(node,true)
    assert.ok(bounds.min.x>=-1.44&&bounds.max.x<=1.44&&bounds.max.z<=1.8)
    assert.ok(Math.abs(bounds.max.y-3.825)<1e-5)
  }
  assert.equal(counts.size,2)
  assert.ok(epochModelTypes.has('navalYard')&&hasDamageSmoke('navalYard'))
  assert.ok(ruinModel('navalYard').children.length)
})

test('construction and team markings are independent and the slip reaches either river bank',()=>{
  const first=navalYardModel(0x4398cc,10),second=navalYardModel(0xc54d32,11)
  const livery=node=>node.getObjectByName('yard-livery')
  assert.equal(livery(first).geometry,livery(second).geometry)
  assert.equal(livery(first).material.color.getHex(),0x4398cc)
  assert.equal(livery(second).material.color.getHex(),0xc54d32)
  dockPose(first,4,0)
  assert.ok(!first.children[0].visible&&!first.children[1].visible)
  assert.ok(second.children[0].visible&&second.children[1].visible)
  dockPose(first,4,.2)
  assert.ok(first.children[0].visible&&!first.children[1].visible)
  for(const z of [-5.5,-4.153,3.8,5.27]){
    first.position.z=z
    dockPose(first,z)
    assert.ok(first.children[1].visible)
    first.updateMatrixWorld(true)
    const bounds=new Box3().setFromObject(first.getObjectByName('yard-slipway'),true)
    const edge=z<0?-bounds.max.z:bounds.min.z
    assert.ok(Math.abs(edge-2.1)<.1)
  }
})

test('both banks leave standing room under the launch lintel and a full-height shutter on land',()=>{
  for(const epoch of [10,12])for(const bank of [-1,1]){
    const node=navalYardModel(0x4398cc,epoch)
    node.position.z=bank*4.5
    dockPose(node,node.position.z)
    node.updateMatrixWorld(true)
    const hit=(x,y,z,dx,dy,dz)=>{
      const start=node.localToWorld(new Vector3(x,y,z))
      const dir=new Vector3(dx,dy,dz).transformDirection(node.matrixWorld)
      return new Raycaster(start,dir).intersectObject(node)[0].distance
    }
    for(const x of [-.54,-.36,0,.36,.54]){
      const deck=1-hit(x,1,1.64,0,-1,0)
      const lintel=1+hit(x,1,1.6,0,1,0)
      assert.ok(Math.abs(lintel-deck-2.16)<1e-5)
      for(const y of [.22,1,2.29]){
        const depth=hit(x,y,2,0,0,-1)
        assert.ok(depth>.39&&depth<.45)
      }
      const floor=1-hit(x,1,.1,0,-1,0)
      const roof=1+hit(x,1,.1,0,1,0)
      assert.ok(roof-floor>2.2)
      for(const y of [.24,1,2.31])assert.ok(hit(x,y,-.4,0,0,1)>1)
    }
  }
})

test('deck controls are reachable and the parked hook clears the centre of the slip',()=>{
  for(const epoch of [10,12])for(const bank of [-1,1])for(let i=0;i<=17;i++){
    const node=navalYardModel(0x4398cc,epoch)
    const z=bank*(3.8+i/10)
    node.position.z=z
    dockPose(node,z)
    node.updateMatrixWorld(true)
    const ray=(origin,dir)=>new Raycaster(node.localToWorld(new Vector3(...origin)),
      new Vector3(...dir).transformDirection(node.matrixWorld)).intersectObject(node)[0].distance
    const floor=.17
    for(const x of [.81,.91,1.02,1.12])for(const depth of [-1.36,-1.23,-1.10]){
      const height=1-ray([x,1,depth],[0,-1,0])
      assert.ok(Math.abs(height-floor)<1e-5,JSON.stringify({x,depth,z,height}))
    }
    for(const y of epoch===10?[1.38]:[1.224,1.376]){
      const reach=ray([1.056,y,-1.23],[0,0,1])
      assert.ok(y-floor>=1&&y-floor<=1.25)
      assert.ok(reach>.28&&reach<.4)
    }
    const hook=1+ray([0,1,-1.47],[0,1,0])
    assert.ok(hook-floor>2.2&&hook-floor<2.26)
    for(const x of [-.36,0,.36]){
      const clearance=ray([x,.23,-1.7],[0,0,1])
      assert.ok(clearance>2)
    }
  }
})
