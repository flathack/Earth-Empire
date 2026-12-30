import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {fish,marineCommand} from '../src/fishing.js'

const coast={mapType:'generated',terrainVersion:4,terrainKind:1,mapSize:2,mapPlayers:2,seed:42}

// Capture every position, waypoint stack, order, fractional effort and balance.
// Baseline from the JS fishing loop in 7144940. Only atan2 is host-dependent.
function trip(settings,position,stock,bonus=0){
  const boat={id:1,type:'boat',owner:0,hp:120,load:0,...position}
  const school={id:2,type:'fish',owner:-1,...stock}
  const player={food:100,civilization:{mask:[0,0,bonus]}}
  const game={settings,players:[player],entities:[boat,school]}
  const hash=createHash('sha256')
  const dock=(x,z,owner=0,buildLeft=0)=>{
    const site={id:game.entities.length+1,type:'dock',owner,hp:2000,buildLeft,x,z}
    game.entities.push(site)
    return site
  }
  const order=(type,target)=>assert.equal(marineCommand([boat],{type},target,settings),null)
  let ticks=0
  function until(done){
    do{
      assert.ok(++ticks<1000&&boat.order)
      fish(game,boat,new Map(game.entities.map(e=>[e.id,e])))
      hash.update(JSON.stringify([boat.x,boat.z,boat.facing?.toFixed(12),boat.load,boat.order,school.hp,player.food]))
    }while(!done())
    return ticks
  }
  return {boat,school,player,dock,order,until,digest:()=>hash.digest('hex')}
}

test('coastal fishing keeps its waypoint stack, waits for a new dock and carries bonus work into a partial catch',()=>{
  const {boat,school,player,dock,order,until,digest}=trip(coast,{x:-49.15,z:4.78},{x:-37,z:-25,hp:23},32)
  const first=dock(-52.65,4.78),replacement=dock(-52,-8,0,1)
  dock(-49,-10,1)
  order('gather',school)
  until(()=>true)
  assert.equal(boat.order.path.length,13)
  assert.deepEqual(boat.order.path.at(-1),{x:-49,z:3})
  const t1=until(()=>boat.order.returning)
  assert.deepEqual([boat.load,school.hp,boat.order.effort],[20,3,80])
  until(()=>true)
  assert.deepEqual([boat.order.portX,boat.order.portZ],[-49.15,4.78])
  first.hp=0
  const waiting=structuredClone(boat)
  until(()=>true)
  assert.deepEqual(boat,waiting)
  replacement.buildLeft=0
  until(()=>true)
  assert.deepEqual([boat.order.portX,boat.order.portZ],[-48.5,-8])
  const t2=until(()=>player.food>100)
  assert.deepEqual([player.food,boat.load,boat.order.effort],[120,0,80])
  const t3=until(()=>!boat.order)
  assert.deepEqual([player.food,boat.load,school.hp],[123,0,0])
  assert.deepEqual([t1,t2,t3],[145,212,350])
  assert.equal(digest(),'54a46efb52e98d22f73d132b74efadfe2b0c21c1390e4854d51355d095134212')
})

test('manual unloading honors the chosen port, then uses entity order for tied reachable replacements',()=>{
  const {boat,school,player,dock,order,until,digest}=trip({mapType:'river'},{x:-18,z:1.4},{x:-18,z:1.4,hp:40})
  const chosen=dock(-42,4.5)
  dock(-12,4.5)
  dock(-24.65,4.5)
  dock(-18,4,1)
  dock(-18,4,0,10)
  order('gather',school)
  until(()=>boat.load===7)
  order('unload',chosen)
  until(()=>true)
  assert.equal(boat.x,-18.325)
  chosen.hp=0
  until(()=>true)
  assert.equal(boat.x,-18)
  const end=until(()=>!boat.order)
  assert.deepEqual([player.food,boat.load,school.hp],[107,0,33])
  assert.equal(end,34)
  assert.equal(digest(),'625646cb3bd8b68990ff02f692dbbb9e023ee5a4b61e404afa4156c1d96120e5')
})
