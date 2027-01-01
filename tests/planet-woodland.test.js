import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {treeCrown} from '../web/crown.js'
import {treeWood,treeDetail} from '../web/tree-model.js'
import {planetCover} from '../web/planet-cover.js'

test('forest transitions retain every visible tree and leave harvestable models untouched',()=>{
  const trees=[13,14,15].map(id=>{
    const {canopy,tips}=treeCrown(id)
    return new T.Group().add(canopy,treeWood(id,tips))
  })
  const geometry=new T.BufferGeometry(),material=new T.MeshBasicMaterial()
  const land={terrain:{geometry},groundAt:()=>2,tuft:geometry,stalks:material,rockGeo:geometry,rockMat:material}
  const bark=trees[0].getObjectByName('trunk').material
  const cover=planetCover(new T.Scene(),{seed:42,radius:2048},land,{land:{visible:false}},{level:()=>0},trees)
  const original=trees[0].children[0]
  const [trunk,crown]=cover.woods[0]
  assert.notEqual(crown.geometry,original.geometry)
  assert.equal(crown.geometry.index.count,2*original.geometry.index.count)
  assert.equal(crown.material.map,original.material.map)
  assert.notEqual(crown.material,original.material)
  assert.ok(crown.castShadow&&crown.receiveShadow&&trunk.castShadow&&trunk.receiveShadow)
  const shader=(m,type)=>{
    const {vertexShader,fragmentShader}=T.ShaderLib[type]
    const s={uniforms:{},vertexShader,fragmentShader}
    m.onBeforeCompile(s)
    return s
  }
  const leaves=shader(crown.material,'lambert')
  assert.equal(cover.followDepth.value,0)
  for(const m of [crown,trunk,original,trees[0].getObjectByName('trunk')]){
    const s=shader(m.material,m.name==='trunk'||m===trunk?'standard':'lambert')
    assert.equal(s.uniforms.followDepth,cover.followDepth)
    assert.match(s.fragmentShader,/-sightPosition.z<followDepth/)
    assert.equal(m.castShadow,true)
    assert.equal(m.customDepthMaterial,undefined)
  }
  assert.equal(shader(bark,'standard').uniforms.followDepth,undefined)
  const centre=leaves.uniforms.forestCentre.value
  assert.equal(centre,shader(trunk.material,'standard').uniforms.forestCentre.value)
  assert.match(leaves.fragmentShader,/threshold<fringe/)
  assert.match(leaves.vertexShader,/smoothstep\(68\.,90\./)
  assert.equal(shader(original.material,'lambert').uniforms.forestCentre,undefined)
  const positions=()=>{
    const result=new Map()
    for(const [bark,leaf] of cover.woods){
      assert.equal(bark.count,leaf.count)
      for(let i=0;i<bark.count;i++){
        const [x,,z]=new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(bark.instanceMatrix.array,i*16))
        result.set(x+':'+z,[x,z])
      }
    }
    return result
  }
  cover.update([0,0],[],0)
  const before=positions()
  assert.equal(before.size,724)
  assert.equal(cover.woods[1][0].count,385)
  cover.update([9,0],[],1)
  assert.equal(centre.x,9)
  assert.deepEqual(positions(),before)
  cover.update([10,0],[],2)
  const after=positions()
  for(const [id,[x,z]] of before)if(Math.hypot(x-10,z)<90)assert.ok(after.has(id))
  for(const [id,[x,z]] of after)if(Math.hypot(x,z)<90)assert.ok(before.has(id))
  treeDetail(trees[0],8,false)
  assert.equal(original.geometry.index.count,768*3)
  assert.equal(crown.geometry.index.count,384*3)
  cover.dispose()
  assert.equal(trees[0].getObjectByName('trunk').material,bark)
})
