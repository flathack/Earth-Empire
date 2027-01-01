import test from 'node:test'
import {buildings,footprint} from '../web/construction.js'
import {kernel} from '../web/kernel.js'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {checkSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {canTarget,playerView,updateVision} from '../src/visibility.js'

function setup(profile='EE',mapType='river'){
  const game=createGame(2,{profile,mapType,seed:mapType==='plains'?42:undefined})
  const get=type=>game.entities.find(e=>e.type===type)
  const deer=get('deer'),worker=get('villager'),soldier=get('soldier')
  const hunt={type:'gather',target:deer.id,ids:[worker.id]}
  const attack={type:'attack',target:deer.id,ids:[soldier.id]}
  return {game,deer,worker,soldier,hunt,attack}
}
function until(game,tick){
  while(game.tick<tick)step(game)
}
for(const profile of ['EE','AoC'])for(const map of ['river','plains']){
  test(profile+' '+map+' hunting, transit, reload and replay',()=>{
    const {game,deer,worker,hunt}=setup(profile,map)
    const fog=updateVision(game),log=recordFrom(game,fog)
    assert.ok(canTarget(game,fog[0],hunt))
    assert.equal(command(game,0,hunt),null)
    recordOrder({game,replay:log},0,1,hunt)
    while(deer.type==='deer'&&game.tick<100){
      step(game)
      assert.ok(!worker.load)
    }
    assert.equal(deer.type,'carcass')
    assert.equal(deer.hp,120)
    assert.equal(game.players[0].food,1200)
    assert.equal(playerView(game,0,fog[0]).entities.find(e=>e.id===deer.id).born,game.tick)
    until(game,game.tick+20)
    // The ranged shot leaves a short walk to the carcass.
    assert.equal(worker.load,8)
    const saved=JSON.parse(JSON.stringify({version:1,seats:['a','b'],game,fog:updateVision(game,fog),replay:log}))
    checkSave(saved)
    for(const tick of [600,3000]){
      until(game,tick)
      until(saved.game,tick)
      assert.equal(checksum(game),checksum(saved.game))
      assert.equal(checksum(game),checksum(replay(log,tick)))
      const delivered=game.players[0].food-1200
      console.log(profile,map,tick,'kill',deer.born,'delivered',delivered,'load',worker.load,'remaining',deer.hp)
      assert.equal(delivered+worker.load+deer.hp,120)
    }
    assert.equal(game.players[0].food,1320)
    assert.ok(!worker.order&&!game.entities.includes(deer))
  })
}
test('soldiers leave less meat, expiration before harvesting protects cargo',()=>{
  const {game,deer,soldier,worker,hunt,attack}=setup()
  assert.equal(command(game,0,{...hunt,ids:[soldier.id]}),'villager')
  assert.equal(command(game,0,{...attack,ids:[worker.id]}),'target')
  assert.equal(command(game,0,attack),null)
  until(game,120)
  assert.equal(deer.type,'carcass')
  assert.equal(deer.hp,24)
  assert.equal(command(game,0,attack),'target')
  until(game,deer.born+1192)
  Object.assign(worker,{x:deer.x,z:deer.z})
  assert.equal(command(game,0,hunt),null)
  until(game,deer.born+1199)
  const meat=worker.load
  assert.ok(meat>0&&deer.hp>0)
  step(game)
  assert.ok(!game.entities.includes(deer))
  until(game,1500)
  assert.equal(game.players[0].food,1200+meat)
})
test('stop and fog cancel pursuit and leave no tracking marker',()=>{
  const {game,deer,worker,hunt,attack}=setup()
  let fog=updateVision(game)
  assert.equal(command(game,0,hunt),null)
  assert.equal(command(game,0,{type:'stop',ids:hunt.ids}),null)
  until(game,50)
  assert.notEqual(deer.x,deer.home)
  assert.equal(deer.hp,12)
  assert.equal(command(game,0,hunt),null)
  deer.x=45
  fog=updateVision(game,fog)
  assert.equal(worker.order,null)
  for(const cmd of [hunt,attack])assert.equal(canTarget(game,fog[0],cmd),false)
  assert.ok(!playerView(game,0,fog[0]).entities.some(e=>e.id===deer.id))
})
test('legacy saves stay wildlife-free and incompatible hunting versions fail closed',()=>{
  const {game}=setup()
  delete game.hunting
  game.entities=game.entities.filter(e=>e.type!=='deer')
  const fog=updateVision(game)
  const data={version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
  checkSave(data)
  until(game,250)
  assert.equal(checksum(game),checksum(replay(data.replay,250)))
  assert.ok(!game.entities.some(e=>e.type==='deer'))
  game.hunting=1
  assert.throws(()=>checkSave(data),/Jagdversion/)
  data.replay.initial.game.hunting=game.hunting=2
  assert.throws(()=>checkSave(data),/Jagdversion/)
})

test('grazing bounds cover every building footprint and reject only distant obstacles',()=>{
  const largest=kernel.arena_radius()
  for(const type of [...Object.keys(buildings),'capital','town','boat','tree','deer']){
    for(const housing of [undefined,1,2])
      assert.ok(footprint({type,arena:2,housing,owner:-1})<=largest,type)
  }
  for(const [offset,blocked] of [[-.001,true],[.001,false]]){
    const {game,deer}=setup()
    game.tick=39
    Object.assign(deer,{x:-20,home:-20,z:-30})
    const next=deer.x+kernel.deer_stride(40,-2-deer.id)
    assert.ok(next>deer.x)
    game.entities.push({type:'colosseum',arena:2,owner:0,id:game.nextId++,hp:3500,maxHp:3500,
      x:next+largest+footprint(deer)+offset,z:deer.z})
    step(game)
    assert.equal(deer.x,blocked?deer.home:next)
  }
})
