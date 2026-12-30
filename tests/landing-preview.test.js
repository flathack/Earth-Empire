import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {landingView} from '../web/landing-view.js'
import {landingPlaces,shoreStop} from '../web/landing.js'
import {disembark} from '../src/transport.js'

function setup(){
  const ship={id:1,type:'boat',hp:240,transport:true,owner:0,x:-18,z:1,
    passengers:[2,3,4,5].map(id=>({id,hp:30,owner:0,type:'villager'}))}
  const game={settings:{},transport:2,tick:1,entities:[ship]}
  const scene=new T.Scene(),changes=[]
  const preview=landingView(scene,()=>0)
  preview.reset(reason=>changes.push(reason))
  const visible=()=>scene.children[0].visible?scene.children[0].children.filter(n=>n.visible):[]
  const draw=p=>preview.draw(game,ship,p)
  return {ship,game,changes,preview,visible,draw}
}

test('the four rings agree with an immediate landing around an occupied centre',()=>{
  const {ship,game,draw,visible,changes,preview}=setup()
  const p={x:-17.8125,z:5.25,y:0}
  game.entities.push({...p,id:8,type:'soldier',owner:1,hp:20})
  const before=structuredClone(game)
  draw(p)
  assert.deepEqual(game,before)
  assert.deepEqual(changes,['ready'])
  const predicted=visible().map(({position:{x,z}})=>({x,z}))
  assert.equal(predicted.length,4)
  assert.ok(predicted.every(q=>q.x!==p.x))
  assert.equal(disembark(game,[ship],p),null)
  assert.deepEqual(game.entities.slice(-4).map(({x,z})=>({x,z})),predicted)
  preview.reset()
  assert.equal(visible().length,0)
})

test('the same cursor refreshes after a change of occupancy and never reserves land',()=>{
  const {ship,game,draw,changes,visible}=setup()
  const p={x:-32.125,z:-5,y:0}
  const stop=shoreStop(game.settings,ship,p)
  assert.deepEqual(stop,{x:p.x,z:-2})
  draw(p)
  assert.equal(visible().length,4)
  game.entities.push({id:9,...p,type:'babel',hp:1,owner:1})
  game.tick++
  draw(p)
  assert.equal(visible().length,2)
  assert.equal(landingPlaces(game,ship,p,stop),null)
  assert.equal(ship.passengers.length,4)
  game.entities.at(-1).planned=true
  game.tick++
  draw(p)
  draw({x:-18,z:0,y:0})
  assert.deepEqual(changes,['approach','blocked','approach','invalid'])
  draw(null)
  assert.equal(changes.at(-1),null)
  assert.equal(visible().length,0)
})

test('old transport revisions cannot preview a voyage',()=>{
  const {game,draw,changes}=setup()
  game.transport=1
  draw({x:-32.125,z:-5,y:0})
  assert.deepEqual(changes,['invalid'])
})

test('tangent contacts retain the original server rounding and passenger order',()=>{
  const {game,ship}=setup()
  Object.assign(ship,{x:-7,z:2})
  const p={x:-7,z:5}
  const obstacle={id:6,type:'soldier',owner:1,hp:3}
  game.entities.push(obstacle)
  for(let i=0;i<10000;i++){
    obstacle.x=p.x+.71*Math.cos(i)
    obstacle.z=p.z+.71*Math.sin(i)
    const free=Math.hypot(obstacle.x-p.x,obstacle.z-p.z)>=.71
    const plan=landingPlaces(game,ship,p)
    assert.equal(plan[0].x===p.x,free)
  }
})

test('all fourteen markers agree with the server across multiple ranks',()=>{
  const {ship,game,draw,visible}=setup()
  game.transport=4
  game.players=[{ferryLevel:5}]
  ship.passengers=Array.from({length:14},(_,i)=>({...ship.passengers[0],id:i+2}))
  const p={x:-18.125,z:5.25,y:0}
  draw(p)
  const predicted=visible().map(({position:{x,z}})=>({x,z}))
  assert.equal(predicted.length,14)
  assert.equal(disembark(game,[ship],p),null)
  assert.deepEqual(game.entities.slice(-14).map(({x,z})=>({x,z})),predicted)
})
