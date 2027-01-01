import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {finishLodge,roofDetail} from '../web/lodge.js'
import {lodgeModel,fitTrainingGround} from '../web/lodges.js'

const glb=await readFile(new URL('../web/lodge.glb',import.meta.url))
const {scene:house}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'')
finishLodge(house)
const kinds=['town','barracks','archery']

function digest(model){
  model.updateMatrixWorld(true)
  let hash=2166136261,meshes=0,vertices=0
  const positions=[],colors=[],tints=[]
  const point=new T.Vector3()
  model.traverse(node=>{
    if(!node.isMesh)return
    meshes++
    const p=node.geometry.attributes.position
    vertices+=p.count
    for(let i=0;i<p.count;i+=Math.max(1,Math.floor(p.count/23))){
      point.fromBufferAttribute(p,i).applyMatrix4(node.matrixWorld)
      for(const value of point.toArray())positions.push(+value.toFixed(3))
    }
    const c=node.geometry.attributes.color
    if(c)for(let i=0;i<c.count;i+=Math.max(1,Math.floor(c.count/17)))colors.push(+c.getX(i).toFixed(3))
    tints.push(node.material.color.getHexString())
  })
  for(const value of positions)hash=Math.imul(hash^Math.round((value+20)*1e4),16777619)>>>0
  for(const value of colors)hash=Math.imul(hash^Math.round(value*1e4),16777619)>>>0
  const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3())
  return {hash:hash.toString(16),meshes,vertices,tints:tints.join(','),
    minY:+box.min.y.toFixed(2),maxY:+box.max.y.toFixed(2),size:size.toArray().map(value=>+value.toFixed(2))}
}

for(const kind of kinds){
  test(kind+' has four distinct epoch styles with grounded finite geometry',()=>{
    const models=[3,6,9,12].map(epoch=>lodgeModel(kind,house,0x4398cc,epoch))
    const signatures=models.map(digest)
    assert.equal(new Set(signatures.map(row=>row.hash)).size,4,kind)
    for(const [i,row] of signatures.entries()){
      const modern=i===3&&kind==='town'
      assert.equal(row.meshes,modern||i===1&&kind!=='archery'?4:3)
      assert.ok(row.vertices>(modern?6000:10000),kind)
    }
    assert.equal(new Set(signatures.map(row=>row.tints)).size,4,kind)
    assert.ok(new Set(signatures.map(row=>row.maxY)).size>=3,kind+' silhouettes')
    const flags=signatures[0]
    assert.equal(flags.minY>=-.35&&flags.minY<=-.1,true,kind)
    assert.ok(signatures.slice(1).every(row=>row.maxY>flags.maxY),kind+' taller epochs')
    for(const model of models){
      assert.equal(model.children.length,model.userData.townStage?4:2)
      model.traverse(node=>{
        if(!node.isMesh)return
        assert.equal(node.castShadow,true)
        assert.equal(node.receiveShadow,true)
        assert.ok(node.material.isMeshStandardMaterial)
        const {position,normal}=node.geometry.attributes
        assert.ok(normal.array.every(Number.isFinite))
        for(let i=0;i<position.count;i+=Math.max(1,Math.floor(position.count/31))){
          assert.ok(Number.isFinite(position.getX(i))&&Number.isFinite(position.getY(i))&&Number.isFinite(position.getZ(i)))
        }
      })
    }
    assert.deepEqual(digest(lodgeModel(kind,house,0x4398cc,4)),digest(lodgeModel(kind,house,0x4398cc,5)))
    assert.deepEqual(digest(lodgeModel(kind,house,0x4398cc,kind==='town'?13:15)),digest(lodgeModel(kind,house,0x4398cc,12)))
  })
}

test('lodge epoch styles keep team colour, base materials and copies isolated',()=>{
  const timber=house.getObjectByName('Timber').material
  const reed=house.getObjectByName('Reed').material
  assert.equal(timber.color.getHex(),0xffffff)
  assert.equal(reed.color.getHex(),0xffffff)
  for(const kind of kinds)for(const epoch of [3,6,9,12]){
    const blue=lodgeModel(kind,house,0x4398cc,epoch),red=lodgeModel(kind,house,0xc54d32,epoch)
    assert.notEqual(blue,red)
    assert.equal(blue.children[0].scale.x,red.children[0].scale.x)
    const blueHash=digest(blue).hash,redHash=digest(red).hash
    if(kind==='town'&&epoch>=12)assert.notEqual(digest(blue).tints,digest(red).tints)
    else assert.notEqual(blueHash,redHash,kind+' '+epoch+' team colour')
    blue.scale.y=.3
    assert.equal(red.scale.y,1)
    assert.equal(house.getObjectByName('Timber').material.color.getHex(),0xffffff)
    assert.equal(house.getObjectByName('Reed').material.color.getHex(),0xffffff)
  }
  assert.equal(lodgeModel('town',house,0x4398cc,3).children[0].getObjectByName('Timber').material,timber)
  assert.throws(()=>lodgeModel('farm',house,0x4398cc,3),/Unsupported lodge model/)
})

for(const kind of ['town','barracks'])test(kind+' shares stone surfaces but switches detail and team colours independently',()=>{
  const make=(epoch,color=0x4398cc)=>lodgeModel(kind,house,color,epoch)
  for(const epoch of [3,5,9,12,15])assert.equal(make(epoch).getObjectByName('keep-stone'),undefined)
  const blue=make(6),red=make(8,0xc54d32)
  const wall=blue.getObjectByName('keep-stone'),other=red.getObjectByName('keep-stone')
  assert.equal(wall.parent,blue.children[1])
  assert.equal(wall.material,other.material)
  assert.equal(wall.geometry,other.geometry)
  assert.notDeepEqual(blue.children[1].geometry.attributes.color.array,red.children[1].geometry.attributes.color.array)
  const {map,normalMap,roughnessMap,aoMap}=wall.material
  assert.equal(roughnessMap,aoMap)
  for(const layer of [map,normalMap,aoMap]){
    assert.equal(layer.image.width,256)
    assert.equal(layer.image.height,256)
    assert.equal(layer.wrapT,T.RepeatWrapping)
    assert.equal(layer.wrapS,T.RepeatWrapping)
    assert.ok(layer.generateMipmaps)
  }
  const clone=blue.clone(),copy=clone.getObjectByName('keep-stone')
  roofDetail(clone,30)
  const far=copy.geometry,near=wall.geometry
  assert.ok(far.index.count<near.index.count/2)
  assert.ok(near.index.count/3<2400)
  for(const geo of [near,far]){
    assert.ok(geo.attributes.uv.array.every(Number.isFinite))
    assert.ok(geo.attributes.normal.array.every(Number.isFinite))
    assert.ok(geo.index.array.every(i=>i<geo.attributes.position.count))
    geo.computeBoundingBox()
    assert.ok(geo.boundingBox.min.y<=0&&geo.boundingBox.max.y>5.5)
  }
  roofDetail(clone,26)
  assert.equal(copy.geometry,far)
  roofDetail(clone,24)
  assert.equal(copy.geometry,near)
  roofDetail(clone,26)
  assert.equal(copy.geometry,near)
  roofDetail(clone,10,true)
  assert.equal(copy.geometry,far)
  assert.equal(other.geometry,near)
})

for(const kind of ['barracks','archery'])test(kind+' fits its four-unit foundation across epochs',()=>{
  for(const epoch of [3,6,9,12]){
    const model=lodgeModel(kind,house,0x4398cc,epoch)
    fitTrainingGround(model,kind)
    const box=new T.Box3().setFromObject(model,true)
    for(const axis of ['x','z']){
      assert.ok(box.min[axis]>=-2&&box.max[axis]<=2,kind+' '+epoch+' '+axis)
    }
    assert.ok(box.max.x-box.min.x>3.5)
    assert.equal(model.scale.y,1)
  }
})

test('adult clearance under the rendered hall lintel after fitting each plot',()=>{
  for(const kind of kinds)for(const epoch of [3,6,9,12]){
    const model=lodgeModel(kind,house,0x4398cc,epoch)
    fitTrainingGround(model,kind)
    if(kind==='town'&&epoch>=12){
      const size=new T.Box3().setFromObject(model.getObjectByName('town-door'),true).getSize(new T.Vector3())
      assert.ok(Math.abs(size.x-1.8)<1e-5&&Math.abs(size.y-2.2)<1e-5)
      continue
    }
    const hall=model.children[0],timber=hall.getObjectByName('Timber')
    const p=timber.geometry.attributes.position
    let underside=Infinity,post=Infinity
    for(let i=0;i<p.count;i++){
      const x=Math.abs(p.getX(i)),z=Math.abs(p.getZ(i)),y=p.getY(i)
      if(Math.abs(x-2.94)<.001)underside=Math.min(underside,y*hall.scale.y)
      if(Math.abs(y+.28)<.001&&z>2.9)post=Math.min(post,x*hall.scale.x)
    }
    assert.ok(underside>2.1&&underside<2.65,kind+' lintel '+underside)
    assert.ok(post*2>=.9&&post*2<1.3,kind+' opening '+post*2)
  }
})

test('archery targets, fence and canopy leave an adult approach to the door',()=>{
  const passage=new T.Box3(new T.Vector3(-.5,0,.24),new T.Vector3(.5,2.1,2))
  const triangle=new T.Triangle()
  for(const epoch of [3,6,9,12]){
    const model=lodgeModel('archery',house,0x4398cc,epoch)
    fitTrainingGround(model,'archery')
    model.updateMatrixWorld(true)
    const detail=model.getObjectByName('lodge-detail')
    const p=detail.geometry.attributes.position
    for(let i=0;i<p.count;i+=3){
      triangle.a.fromBufferAttribute(p,i).applyMatrix4(detail.matrixWorld)
      triangle.b.fromBufferAttribute(p,i+1).applyMatrix4(detail.matrixWorld)
      triangle.c.fromBufferAttribute(p,i+2).applyMatrix4(detail.matrixWorld)
      assert.ok(!passage.intersectsTriangle(triangle),'blocked approach in epoch '+epoch)
    }
  }
})
