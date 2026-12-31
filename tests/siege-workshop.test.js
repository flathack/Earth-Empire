import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3} from 'three'
import {siegeWorkshopModel,workshopDetail} from '../web/siege-workshop.js'
import {epochModelTypes} from '../web/epoch-style.js'
import {hasDamageSmoke} from '../web/damage-fx.js'
import {ruinModel} from '../web/ruins.js'
import {cameraPitch} from '../web/camera.js'

test('siege workshop fits the free two-metre site in each era with three construction stages',()=>{
  const heights=new Set()
  for(const epoch of [4,6,7,9,12,14]){
    const model=siegeWorkshopModel(0x4398cc,epoch)
    assert.deepEqual([...new Set(model.children.map(mesh=>mesh.userData.phase))],[0,1,2])
    const bounds=new Box3().setFromObject(model,true)
    assert.ok(bounds.min.y<0&&bounds.min.y>-.2)
    assert.ok(bounds.max.y>4.8&&bounds.max.y<5.2)
    heights.add(bounds.max.y)
    assert.ok(model.children.length<=10)
    let triangles=0
    for(const mesh of model.children){
      assert.ok(mesh.castShadow&&mesh.receiveShadow&&mesh.material.isMeshStandardMaterial)
      const {position,uv,color,normal}=mesh.geometry.attributes
      triangles+=position.count/3
      for(const attr of [position,uv,color,normal]){
        assert.equal(attr.count,position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      for(let i=0;i<position.count;i++)
        assert.ok(Math.hypot(position.getX(i),position.getZ(i))<2)
      if(mesh.name==='wood'||mesh.name==='clay')
        assert.ok(mesh.material.normalMap&&mesh.material.map)
    }
    assert.ok(triangles<6500)
  }
  assert.equal(heights.size,6)
  assert.ok(epochModelTypes.has('siege'))
})

test('placement and team colours are isolated while mesh buffers are shared',()=>{
  const a=siegeWorkshopModel(0x4398cc,4),b=siegeWorkshopModel(0xc54d32,5)
  a.children[0].visible=false
  assert.ok(b.children[0].visible)
  assert.equal(a.children[0].geometry,b.children[0].geometry)
  assert.equal(a.getObjectByName('cloth').material.color.getHex(),0x4398cc)
  assert.equal(b.getObjectByName('cloth').material.color.getHex(),0xc54d32)
  assert.ok(hasDamageSmoke('siege'))
  assert.ok(ruinModel('siege').children.length>0)
  const pitch=entities=>cameraPitch({x:0,z:0},11,0,1,entities)
  assert.ok(pitch([{type:'siege',x:0,z:4}])>pitch([]))
})

test('each hall uses one shared pair of meshes per finish without leaking detail or stage state',()=>{
  const triangles=n=>n.children.filter(m=>m.visible).reduce((a,m)=>a+m.geometry.attributes.position.count/3,0)
  for(const [epoch,last,style] of [[7,8,2],[9,11,3],[12,13,4],[14,15,5]]){
    const a=siegeWorkshopModel(0xde975a,epoch),b=siegeWorkshopModel(0x4398cc,last)
    assert.equal(a.userData.workshopStyle,style)
    assert.equal(b.userData.workshopStyle,style)
    assert.equal(a.getObjectByName('cloth').material.color.getHex(),0xde975a)
    assert.equal(b.getObjectByName('cloth').material.color.getHex(),0x4398cc)
    const near=triangles(a)
    const buffers=b.children.map(m=>m.geometry)
    assert.ok(a.children.every((m,i)=>m.geometry===buffers[i]))
    workshopDetail(a,24)
    assert.equal(triangles(a),near)
    workshopDetail(a,26)
    const far=triangles(a)
    assert.ok(far>600&&far<near*.5)
    assert.equal(triangles(b),near)
    for(const part of a.children.filter(m=>m.visible)){
      const p=part.geometry.attributes.position
      for(let i=0;i<p.count;i++)assert.ok(Math.hypot(p.getX(i),p.getZ(i))<2)
    }
    workshopDetail(a,23)
    assert.equal(triangles(a),far)
    workshopDetail(a,21)
    assert.equal(triangles(a),near)
    assert.ok(a.children.every((m,i)=>m.geometry===buffers[i]))
    for(const m of a.children){
      if(m.userData.phase===2)m.scale.y=0
      if(m.userData.phase===1)m.userData.planned=true
    }
    for(const lite of [true,false]){
      workshopDetail(a,10,lite)
      assert.ok(a.children.every(m=>m.visible===(m.userData.phase===0)))
    }
  }
})

test('coated steel and task lighting share physically based finishes across the new halls',()=>{
  const [a,b]=[9,15].map(epoch=>siegeWorkshopModel(0xffffff,epoch))
  const steel=a.getObjectByName('steel').material
  assert.equal(steel,b.getObjectByName('steel').material)
  assert.equal(steel.metalnessMap,steel.roughnessMap)
  assert.equal(steel.aoMap,steel.metalnessMap)
  for(const texture of [steel.map,steel.normalMap,steel.roughnessMap]){
    assert.ok(texture.generateMipmaps)
    assert.equal(texture.image.data.length,256*256*4)
  }
  assert.ok(b.getObjectByName('glow').material.emissive.getHex()>0)
})

test('all loading lanes clear the gun envelope through the front half of the hall',async()=>{
  const {gunModel}=await import('../web/gun-model.js')
  const {Triangle,Vector3}=await import('three')
  const guns=new Box3()
  for(const unit of ['basilisk','serpentine','howitzer','paladin','culverin','bronze-cannon',
    'bombard','artillery','colossus','at-57','at-120','thor','hercules']){
    guns.expandByObject(gunModel(unit,0x4398cc),true)
  }
  assert.ok(guns.max.x>.9&&guns.max.y>2.3)
  const triangle=new Triangle()
  for(const [epoch,x] of [[4,-.09],[6,-.09],[7,.21],[9,.09],[12,0],[14,0]]){
    const hall=siegeWorkshopModel(0x4398cc,epoch)
    // Allow 5 cm above rail heads, and 2 cm beyond the wheel hubs.
    const lane=new Box3(new Vector3(x+guns.min.x-.02,.44,0),
      new Vector3(x+guns.max.x+.02,.44+guns.max.y-guns.min.y+.05,1.99))
    for(const distance of [12,35]){
      workshopDetail(hall,distance)
      assert.ok(hall.userData.barHeight>new Box3().setFromObject(hall,true).max.y)
      for(const part of hall.children){
        if(!part.visible)continue
        const p=part.geometry.attributes.position
        for(let i=0;i<p.count;i+=3){
          triangle.a.fromBufferAttribute(p,i)
          triangle.b.fromBufferAttribute(p,i+1)
          triangle.c.fromBufferAttribute(p,i+2)
          if(lane.intersectsTriangle(triangle))assert.fail([epoch,distance,part.name,i,JSON.stringify(triangle.a)].join('/'))
        }
      }
    }
  }
})

test('each apron slopes continuously from the loading floor down to the road',async()=>{
  const {Raycaster,Vector3}=await import('three')
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(const [epoch,x,front,end] of [[4,-.09,.795,1.6],[6,-.09,.795,1.6],[7,.21,.709,1.565],
    [9,.09,.9,1.6],[12,0,1,1.67],[14,0,1,1.67]]){
    const hall=siegeWorkshopModel(0x4398cc,epoch)
    hall.updateMatrixWorld(true)
    const floor=hall.children.filter(n=>n.userData.phase===0)
    for(const offset of [-.8,0,.8]){
      let last
      for(let i=0;i<21;i++){
        ray.ray.origin.set(x+offset,1,front+.001+(end-front-.002)*i/20)
        const [hit]=ray.intersectObjects(floor)
        const y=hit.point.y
        if(!i)assert.ok(y>.33)
        else assert.ok(last-y>.015&&last-y<.019)
        last=y
      }
      assert.ok(last<.02)
    }
  }
})
