import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {stableDetail,stableModel,stableProgress} from '../web/stable-model.js'
import {hasDamageSmoke} from '../web/damage-fx.js'
import {ruinModel} from '../web/ruins.js'
import {epochModelTypes} from '../web/epoch-style.js'
import {cameraPitch} from '../web/camera.js'

test('two-stall stable fits a free two-metre site at each detail level and roof style',()=>{
  const heights=new Set()
  for(const epoch of [3,6,9,12]){
    const model=stableModel(0x4398cc,epoch)
    let near
    for(const distance of [12,35]){
      stableDetail(model,distance)
      let count=0,height=0
      assert.ok(model.children.length<=10)
      for(const m of model.children){
        const {position,normal,color,uv}=m.geometry.attributes
        assert.ok(m.castShadow&&m.receiveShadow&&m.material.isMeshStandardMaterial)
        if(['clay','wood','reed'].includes(m.name))assert.ok(m.material.map&&m.material.normalMap)
        for(const a of [position,normal,color,uv]){
          assert.ok(a.array.every(Number.isFinite))
          assert.equal(a.count,position.count)
        }
        count+=position.count/3
        for(let i=0;i<position.count;i++){
          const x=position.getX(i),z=position.getZ(i),y=position.getY(i)
          assert.ok(Math.hypot(x,z)<2)
          assert.ok(y>=-.13&&y<3.7)
          height=Math.max(height,y)
        }
      }
      if(distance===12){
        near=count
        heights.add(height)
        assert.ok(near<15000)
      }else assert.ok(count<near*.4)
    }
  }
  assert.equal(heights.size,4)
  assert.ok(epochModelTypes.has('stable')&&hasDamageSmoke('stable'))
  assert.ok(ruinModel('stable').children.length)
  const pitch=entities=>cameraPitch({x:0,z:0},11,0,1,entities)
  assert.ok(pitch([{type:'stable',x:0,z:4}])>pitch([]))
})

test('construction stages and detail switching preserve independent team and selection state',()=>{
  const a=stableModel(0x4398cc,4),b=stableModel(0xd43a26,5)
  const horses=a.getObjectByName('horses'),near=horses.geometry
  const marker=new Group()
  a.add(marker)
  assert.equal(near,b.getObjectByName('horses').geometry)
  assert.equal(a.getObjectByName('cloth').material.color.getHex(),0x4398cc)
  assert.equal(b.getObjectByName('cloth').material.color.getHex(),0xd43a26)
  for(const [progress,phases] of [[0,[]],[.1,[0]],[.5,[0,1]],[.9,[0,1,2]],[1,[0,1,2,3]]]){
    stableProgress(a,progress)
    for(const distance of [25,23,19]){
      stableDetail(a,distance)
      assert.deepEqual([...new Set(a.children.filter(m=>m.isMesh&&m.visible).map(m=>m.userData.phase))],phases)
      assert.equal(horses.geometry===near,distance===19)
      assert.equal(horses.scale.y,1)
      assert.ok(marker.visible&&b.children.every(m=>m.visible))
    }
  }
  stableDetail(a,8,true)
  assert.notEqual(horses.geometry,near)
  assert.equal(near,b.getObjectByName('horses').geometry)
})
