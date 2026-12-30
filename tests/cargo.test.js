import test from 'node:test'
import assert from 'node:assert/strict'
import {convoy} from './helpers/cargo.js'
import {command,step} from '../src/sim.js'
import {cargoSlots} from '../web/cargo.js'
import {population} from '../web/population.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {landingPlaces} from '../web/landing.js'

for(const profile of ['EE','AoC']){
  test(profile+' mixed cargo uses ten slots but seven landing positions and survives replay',()=>{
    const {game,ship,units}=convoy(profile)
    const board=party=>({type:'board',ids:party.map(e=>e.id),target:ship.id})
    const data={game,seats:['a','b'],version:1,fog:updateVision(game)}
    data.replay=recordFrom(game,data.fog)
    const send=cmd=>{
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    const pop=population(game,0)
    assert.equal(cargoSlots(game,units),11)
    send(board(units.slice(0,3)))
    const before=checksum(game)
    assert.equal(command(game,0,board(units.slice(3))),'hold')
    assert.equal(checksum(game),before)
    send(board(units.slice(3,7)))
    assert.equal(cargoSlots(game,ship.passengers),10)
    assert.equal(ship.passengers.length,7)
    assert.deepEqual(population(game,0),pop)
    const contact=playerView(game,1,{vision:'2'.repeat(10000),known:[]}).entities.find(e=>e.id===ship.id)
    assert.equal(contact.passengers,undefined)
    const {payload,format}=encodeMatch(data)
    const saved=JSON.parse(JSON.stringify({...payload,format}))
    checkSave(saved)
    const bad=structuredClone(saved)
    const last=bad.game.entities.find(e=>e.id===units[7].id)
    bad.game.entities=bad.game.entities.filter(e=>e!==last)
    bad.game.entities.find(e=>e.id===ship.id).passengers.push(last)
    assert.throws(()=>checkSave(bad),IncompatibleSave)
    const land={type:'land',ids:[ship.id],x:-24,z:4.5}
    send(land)
    for(let i=0;i<60;i++)step(game)
    assert.equal(ship.passengers.length,0)
    assert.deepEqual(game.entities.slice(-7).map(e=>e.id),units.slice(0,7).map(e=>e.id))
    assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  })
  for(const revision of [1,2])test(profile+' legacy hold '+revision+' still uses four heads',()=>{
    const {game,units,ship}=convoy(profile,revision)
    const board=party=>command(game,0,{type:'board',target:ship.id,ids:party.map(e=>e.id)})
    assert.equal(board(units.slice(0,4)),null)
    assert.equal(cargoSlots(game,ship.passengers),4)
    assert.equal(board(units.slice(4,5)),'hold')
    checkSave({game,seats:['a','b'],version:1})
  })
}

test('ten infantry land as a group when the shoreline has enough room',()=>{
  const {game,ship,units}=convoy('EE')
  ship.passengers=Array.from({length:10},(_,i)=>({...units[4],id:game.nextId++}))
  game.entities=[ship]
  ship.z=2
  assert.equal(landingPlaces(game,ship,{x:-24,z:8}),null)
  const p={x:-24,z:4.5}
  assert.equal(landingPlaces(game,ship,p).length,10)
  assert.equal(command(game,0,{type:'disembark',ids:[ship.id],...p}),null)
  assert.equal(game.entities.length,11)
})
