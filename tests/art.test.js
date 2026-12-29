import {archery} from '../web/archery.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {person,pose} from '../web/people.js'
import {Box3,Vector3} from 'three'
import {roster} from '../web/infantry.js'
test('citizen and soldier rigs are independent, grounded and finite through a walk and attack',()=>{
  for(const type of ['villager','soldier']){
    const figure=person(type==='soldier',0x4488bb,1)
    const twin=person(type==='soldier',0x4488bb,1)
    const e={id:1,type}
    pose(figure,e,0,false)
    const box=new Box3().setFromObject(figure,true)
    assert.ok(Math.abs(box.min.y)<.01)
    assert.ok(box.max.y>1.7 && box.max.y<2.8)
    for(let i=0;i<50;i++){
      pose(figure,{...e,order:{type:'attack'}},20*i,true)
      figure.updateMatrixWorld()
      figure.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite)))
    }
    assert.ok(twin.children[0].rotation.x===0)
  }
})

test('all playable infantry and archery outfits have finite geometry, independent poses and a grounded stance',()=>{
  const units=[...roster('AoC'),...archery.filter(u=>u.population===1)]
  const seen=new Set()
  for(const {id,gear} of units){
    const figure=person(true,0x337daa,1,gear,id)
    assert.equal(figure.userData.gear,gear)
    const hand=figure.children[2].children[1].children[0]
    assert.equal(hand.children.length,1,id)
    seen.add(gear)
    pose(figure,{id:1,type:'soldier'},0,false)
    const box=new Box3().setFromObject(figure,true)
    assert.ok(Math.abs(box.min.y)<.01,id)
    assert.ok(box.max.y>1.7 && box.max.y<3.2,id)
    for(const moving of [false,true]){
      pose(figure,{id:1,type:'soldier',order:{type:'attack'}},250,moving)
      figure.updateMatrixWorld()
      figure.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite),id))
      if(figure.userData.ranged){
        const offHand=figure.children[2].children[0].children[0]
        const palm=offHand.localToWorld(new Vector3(0,-.329,0))
        const support=hand.children[0].localToWorld(new Vector3(0,.248,0))
        assert.ok(palm.distanceTo(support)<.001,id)
      }
    }
  }
  assert.deepEqual(seen,new Set('club mace sword spear pike halberd stone log axe musket rifle laser cannon mortar launcher machinegun flame sling bow javelin crossbow'.split(' ')))
})

test('reusing a person id across upgrades cannot return its previous weapon',()=>{
  const build=(gear,unit)=>person(true,0x337daa,7,gear,unit).children[2].children[1].children[0].children[0].geometry
  const spear=build('spear','spearman')
  assert.equal(build('spear','spearman'),spear)
  assert.notEqual(spear,build('rifle','marine'))
  assert.notEqual(build('rifle','marine'),build('rifle','sniper'))
})
