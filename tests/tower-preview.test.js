import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {landingView} from '../web/landing-view.js'
import {towerPlaces} from '../web/tower-cargo.js'

for(const [unit,count] of [['siege-tower',8],['heavy-siege-tower',12]]){
  test(unit+' preview shows exact exits over walls, blocked areas and the switch back to a boat',()=>{
    const scene=new Scene(),preview=landingView(scene,()=>2)
    const group=scene.children[0]
    const markers=()=>group.children.filter(node=>node.visible)
    const tower={id:1,type:'soldier',unit,x:0,z:0,owner:0,hp:675,
      passengers:Array.from({length:count},(_,i)=>({id:i+2,type:'villager',owner:0}))}
    const wall={id:20,type:'wall',x:1.5,z:0,hp:450,owner:1}
    const game={settings:{mapType:'plains'},tick:0,transport:5,entities:[tower,wall]}
    const statuses=[]
    preview.reset(s=>statuses.push(s))
    const point={x:3.015,y:2,z:.01}
    preview.draw(game,tower,point)
    assert.ok(group.visible)
    assert.equal(markers().length,count)
    assert.deepEqual(markers().map(m=>({x:m.position.x,z:m.position.z})),towerPlaces(game,tower,point))
    preview.draw(game,tower,point)
    assert.deepEqual(statuses,['ready'])
    wall.type='house'
    ++game.tick
    preview.draw(game,tower,point)
    assert.equal(statuses.at(-1),'blocked')
    assert.ok(markers().every(m=>m.geometry.type==='PlaneGeometry'))
    preview.draw(game,tower,null)
    assert.equal(group.visible,false)
    assert.equal(statuses.at(-1),null)
    preview.reset(s=>statuses.push(s))
    const boat={id:30,type:'boat',transport:true,x:-21,z:2,hp:200,owner:0,passengers:[tower.passengers[0]]}
    preview.draw({...game,settings:{mapType:'river'},entities:[boat]},boat,{x:-21,y:2,z:5})
    assert.equal(statuses.at(-1),'ready')
    assert.equal(markers().length,1)
  })
}
