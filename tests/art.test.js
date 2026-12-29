import test from 'node:test'
import assert from 'node:assert/strict'
import {person,pose} from '../web/people.js'
import {Box3} from 'three'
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
