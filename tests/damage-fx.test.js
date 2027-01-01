import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {damageEffects,hasDamageSmoke} from '../web/damage-fx.js'
import {wonderTypes} from '../web/wonders.js'

const building={owner:0,type:'town',id:10,hp:50,maxHp:500,buildLeft:0,x:4.7,z:-8.5}
const vision='0'.repeat(4154)+'2'+'0'.repeat(5845)
function fixture(){
  const scene=new Scene()
  const update=damageEffects(scene)
  assert.equal(scene.children.length,1)
  const [mesh]=scene.children
  assert.equal(mesh.visible,false)
  return {mesh,update}
}

test('effects require completed, damaged, currently visible structures',()=>{
  const {mesh,update}=fixture()
  for(const change of [{hp:225},{hp:0},{hp:500},{remembered:true},{buildLeft:5},
    {type:'soldier'},{type:'tree'},{owner:-1},{x:NaN},{z:14},{x:5}]){
    update({entities:[{...building,...change}],vision},30)
    assert.equal(mesh.visible,false)
    assert.equal(mesh.geometry.instanceCount,0)
  }
  update({entities:[building]},60)
  assert.equal(mesh.visible,false)
  const types=['town','capital','settlement','barracks','archery','granary','farm',
    'house','temple','hospital','university','dock','wall','gate','tower',...wonderTypes]
  assert.equal(types.length,21)
  for(const type of types){
    assert.equal(hasDamageSmoke(type),true,type)
    update({entities:[{...building,type}],vision},600)
    assert.equal(mesh.visible,true,type)
    assert.ok(mesh.geometry.attributes.vent.getY(0)>0,type)
  }
  assert.equal(hasDamageSmoke('soldier'),false)
})

test('repair, removal and fog clear emitters in the same frame',()=>{
  const {mesh,update}=fixture()
  const vents=mesh.geometry.attributes.vent
  for(const change of [{vision:'1'.repeat(10000)},{vision:'0'.repeat(10000)},
    {entities:[{...building,remembered:true}]},{entities:[]},{entities:[{...building,hp:300}]}]){
    const game={entities:[building],vision}
    update(game,4000)
    assert.ok(mesh.geometry.instanceCount>0)
    assert.ok(vents.getW(0)>0)
    update({...game,...change},4016)
    assert.equal(mesh.geometry.instanceCount,0)
    assert.equal(mesh.visible,false)
    assert.ok(vents.array.every(v=>v===0))
  }
})

test('bounded GPU storage and stronger emissions at lower health',()=>{
  const {mesh,update}=fixture()
  const vents=mesh.geometry.attributes.vent
  const entities=[{...building,hp:190},building]
  update({vision,entities},1234)
  assert.ok(vents.getW(0)<vents.getW(1))
  assert.equal(mesh.geometry.instanceCount,2*vents.meshPerAttribute)
  update({vision,entities:Array(3000).fill(building)},1250)
  assert.equal(mesh.geometry.attributes.vent,vents)
  assert.equal(mesh.geometry.instanceCount,vents.count*vents.meshPerAttribute)
  assert.equal(mesh.material.uniforms.seconds.value,1.25)
})

test('active fire overrides the damage threshold on ships and buildings only while visible',()=>{
  const {mesh,update}=fixture()
  for(const type of ['house','boat']){
    const e={...building,type,hp:494,burning:30}
    update({entities:[e],vision},0)
    assert.equal(mesh.visible,true)
    update({entities:[e],vision:'1'.repeat(10000)},100)
    assert.equal(mesh.visible,false)
    delete e.burning
    update({entities:[e],vision},200)
    assert.equal(mesh.visible,false)
  }
})

test('hearth smoke tracks chimney variants, yields to fire and stops in fog',()=>{
  const {mesh,update}=fixture()
  const house={...building,type:'house',hp:500,housing:1}
  const vent=mesh.geometry.attributes.vent
  for(const [epoch,x,y] of [[6,-1.12,4.526],[10,-1.12,4.38]]){
    const game={entities:[house],vision,players:[{epoch}]}
    update(game,100)
    assert.equal(vent.getW(0),2)
    assert.ok(Math.abs(vent.getX(0)-house.x-x)<.001)
    assert.ok(Math.abs(vent.getY(0)-y)<.001)
    update({...game,entities:[house,{...building,burning:true}]},200)
    assert.equal(vent.getW(0),-1)
    assert.equal(vent.getW(1),2)
    update({...game,vision:vision.replace('2','1')},300)
    assert.equal(mesh.visible,false)
  }
  for(const epoch of [3,13]){
    update({entities:[house],vision,players:[{epoch}]},100)
    assert.equal(mesh.visible,false)
  }
})

test('imported structures use their own smoke socket, including mirrored variants',()=>{
  const {mesh,update}=fixture()
  const house={...building,type:'house',hp:500,housing:1}
  const node=new Scene(),anchor=new Scene()
  node.userData.external=true
  anchor.name='anchor_smoke'
  anchor.position.set(-1.35,5.1,-.75)
  node.add(anchor)
  const game={entities:[house],vision,players:[{epoch:6}]}
  update(game,100,new Map([[house.id,node]]))
  const vent=mesh.geometry.attributes.vent
  assert.ok(Math.abs(vent.getX(0)-house.x+1.35)<.001)
  assert.ok(Math.abs(vent.getY(0)-5.1)<.001)
  const roof=new Scene()
  roof.userData.external=true
  update(game,200,new Map([[house.id,roof]]))
  assert.equal(mesh.visible,false)
})

test('smoke passes skip the reconstructed static resource tail',()=>{
  const {mesh,update}=fixture()
  const entities=[building]
  Object.defineProperty(entities,1,{get(){throw Error('unexpected resource scan')}})
  update({entities,vision,staticCount:1},100)
  assert.ok(mesh.visible)
})
