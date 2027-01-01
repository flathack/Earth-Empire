import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3} from 'three'
import {fighterModel,fighterLayer,fighterScale} from '../web/fighter-model.js'
import {airfieldModel,airfieldProgress} from '../web/airfield.js'

const colors=[0x4398cc,0xd85b3f]

test('six distinct airframes share PBR meshes but retain independent rotors and liveries',()=>{
  const sizes=new Set()
  for(let n=0;n<6;n++){
    const a=fighterModel(n,colors[0]),b=fighterModel(n,colors[1])
    const parts=root=>{
      const list=[]
      root.traverse(m=>{if(m.isMesh)list.push(m)})
      return list
    }
    const first=parts(a),second=parts(b)
    assert.ok(first.length<=5)
    assert.ok(first.some(m=>m.material.map&&m.material.normalMap))
    assert.ok(first.some((m,i)=>m.material.color.getHex()===colors[0]&&second[i].material.color.getHex()===colors[1]))
    for(const [i,m] of first.entries()){
      assert.equal(m.geometry,second[i].geometry)
      assert.ok(m.castShadow&&m.receiveShadow&&m.material.isMeshStandardMaterial)
      for(const attr of Object.values(m.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
    }
    assert.equal(!!a.getObjectByName('propeller'),n<3)
    const box=new Box3().setFromObject(a,true)
    assert.ok(box.min.x< -1.3&&box.max.x>1.3)
    assert.ok(box.min.y<0&&box.max.y>(n===5?.34:.45))
    sizes.add(box.max.z-box.min.z)
  }
  assert.equal(sizes.size,6)
})

test('contact visibility, interpolation through the yaw wrap, rewind, refit and shot lifetime',()=>{
  const layer=fighterLayer(x=>x*.1,colors,()=>500)
  const plane={id:1,owner:0,x:0,z:0,facing:Math.PI-.1,hp:500,level:0}
  const group=layer.root
  layer.sync(undefined,0)
  assert.equal(group.children.length,0)
  layer.sync([plane,{...plane,owner:1}],1)
  layer.animate(1)
  assert.equal(group.children.length,2)
  const first=group.children[0],model=first.children[0],rotor=model.getObjectByName('propeller')
  const before=rotor.rotation.z
  const damaged={...plane,x:2,facing:-Math.PI+.1,hp:140}
  layer.sync([{...damaged,shot:{x:4,z:2}}],2,true)
  layer.animate(2.5)
  assert.equal(group.children.length,1)
  assert.equal(model.position.x,1)
  assert.ok(Math.abs(model.rotation.y-Math.PI)<1e-6)
  assert.notEqual(rotor.rotation.z,before)
  assert.ok(first.getObjectByName('smoke').visible)
  assert.ok(first.getObjectByName('impact').visible)
  assert.equal(first.getObjectByName('impact').position.x,4)
  assert.ok(first.getObjectByName('tracer').visible)
  layer.sync([damaged],3,true)
  layer.animate(4)
  assert.equal(first.getObjectByName('impact').visible,false)
  layer.sync([plane],1,false)
  layer.animate(1)
  assert.equal(model.position.x,0)
  assert.equal(first.getObjectByName('smoke').visible,false)
  layer.sync([{...plane,level:5}],2,true)
  assert.equal(group.children.length,1)
  assert.ok(group.getObjectByName('fighter-5'))
  assert.equal(group.getObjectByName('propeller'),undefined)
  layer.sync()
  assert.equal(group.children.length,0)
})

test('extended runway keeps both eras within its surveyed strip and preserves compact fields',()=>{
  for(const epoch of [10,12]){
    const long=airfieldModel(colors[0],epoch,true)
    const apron=long.getObjectByName('airfield-apron')
    const bounds=new Box3().setFromObject(apron,true)
    assert.equal(bounds.min.x,-10)
    assert.equal(bounds.max.x,10)
    assert.ok(Math.abs(bounds.min.y+.6)<.00001)
    assert.ok(apron.children.some(m=>m.material.emissiveIntensity>0&&m.material.emissive.getHex()!==0))
    for(const m of apron.children){
      const p=m.geometry.attributes.position
      for(let i=0;i<p.count;i++){
        if(Math.abs(p.getX(i))>2.3)assert.ok(Math.abs(p.getZ(i)-1.06)<=.80001)
      }
    }
    airfieldProgress(long,.1)
    assert.ok(apron.visible&&apron.scale.y<1)
    const short=airfieldModel(colors[0],epoch)
    assert.ok(new Box3().setFromObject(short,true).max.x<3)
  }
})

test('continental airframes scale all six tiers to human proportions while sharing geometries and clearing the tower',()=>{
  const layer=fighterLayer(()=>0,colors,()=>500)
  for(let n=0;n<6;n++){
    const compact=fighterModel(n,colors[0],false)
    const large=fighterModel(n,colors[0],true)
    const scale=fighterScale(n,true)
    assert.ok(scale>=2.9&&scale<=3.5)
    assert.equal(large.userData.continental,true)
    const compactMeshes=[],largeMeshes=[]
    compact.traverse(m=>{if(m.isMesh)compactMeshes.push(m)})
    large.traverse(m=>{if(m.isMesh)largeMeshes.push(m)})
    assert.equal(largeMeshes.length,compactMeshes.length)
    for(const [i,m] of largeMeshes.entries())assert.equal(m.geometry,compactMeshes[i].geometry)
    const box=new Box3().setFromObject(large,true)
    const span=box.max.x-box.min.x,length=box.max.z-box.min.z
    const cockpitWidth=0.224*scale
    assert.ok(span>=8.7&&span<=11.8,`tier ${n} span ${span}`)
    assert.ok(length>=5.8&&length<=12.2,`tier ${n} length ${length}`)
    assert.ok(cockpitWidth>=0.64&&cockpitWidth<=0.82,`tier ${n} cockpit ${cockpitWidth}`)
    layer.sync([{id:1,owner:0,x:0,z:0,facing:0,hp:500,level:n}],1,false,true)
    layer.animate(1)
    const flying=new Box3().setFromObject(layer.root.children[0].children[0],true)
    assert.ok(flying.min.y>5.8,`tier ${n} clears modern 5.45 m control tower: minY=${flying.min.y}`)
  }
  // Switching back to compact aviation rebuilds at 1x scale and 3.6 m altitude.
  layer.sync([{id:1,owner:0,x:0,z:0,facing:0,hp:500,level:5}],2,false,false)
  layer.animate(2)
  const compactBox=new Box3().setFromObject(layer.root.children[0].children[0],true)
  assert.ok(compactBox.max.x-compactBox.min.x<3.5)
  assert.ok(compactBox.min.y<4.0)
})
