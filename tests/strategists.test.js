import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {strategists,warriorRank,canTrainWarrior} from '../web/warriors.js'
import {fieldCare} from '../src/field-care.js'
import {moraleZones} from '../web/morale.js'

const gameFor=(profile,startEpoch=3)=>createGame(2,{profile,startEpoch,stock:'deathmatch'})
const order=(g,type,kind)=>command(g,0,{type,kind,ids:[1]})
const run=(g,n)=>{while(n-->0)step(g)}
const save=game=>({game,version:1,seats:['a','b']})
for(const profile of ['EE','AoC']){
  const last=profile==='EE'?14:15
  test(profile+' late starts, prices, shared reservation and legacy revisions',()=>{
    for(const s of strategists.slice(0,last-2)){
      const g=gameFor(profile,s.from),p=g.players[0],{food,gold}=p
      g.heroes=2
      assert.equal(order(g,'train',s.id),'epoch')
      g.heroes=3
      assert.equal(order(g,'train',s.id),null)
      assert.equal(canTrainWarrior(g,0),false)
      assert.equal(p.food,food-s.price.food)
      assert.equal(p.gold,gold-s.price.gold)
      checkSave(save(g))
      const corrupt=structuredClone(g)
      corrupt.entities[0].queue[0].paid.gold++
      assert.throws(()=>checkSave(save(corrupt)),IncompatibleSave)
      run(g,s.ticks)
      const unit=g.entities.find(e=>e.unit===s.id)
      assert.equal(unit.hp,s.hp)
      assert.ok(!moraleZones(g.entities).some(z=>z.id===unit.id))
      assert.equal(command(g,0,{type:'attribute',ids:[unit.id],kind:'attack'}),'invalid')
      assert.equal(canTrainWarrior(g,0),false)
      checkSave(save(g))
    }
  })
  test(profile+' promotions retain identity, injury and replay, warrior rank stays independent',()=>{
    const game=gameFor(profile),p=game.players[0]
    assert.equal(order(game,'train','sargon'),null)
    assert.equal(order(game,'train','gilgamesh'),'queued')
    run(game,320)
    const hero=game.entities.find(e=>e.unit==='sargon')
    hero.hp=600
    for(const s of strategists.slice(1,last-2)){
      p.epoch=s.from
      const {gold}=p,{hp,maxHp}=hero
      const fog=updateVision(game),data={...save(game),fog,replay:recordFrom(game,fog)}
      const cmd={type:'upgrade',kind:s.id,ids:[1]}
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,1,cmd)
      run(game,59)
      const copy=structuredClone(data)
      checkSave(copy)
      step(copy.game)
      step(game)
      assert.equal(hero.unit,s.id)
      assert.equal(hero.hp,Math.round(hp*s.hp/maxHp))
      assert.equal(p.gold,gold-100)
      assert.equal(warriorRank(game,0),3)
      assert.equal(checksum(game),checksum(copy.game))
      assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
      checkSave(data)
    }
  })
}

test('field care heals one living friend, excludes enemies, buildings, self and passengers',()=>{
  const game=gameFor('EE')
  assert.equal(order(game,'train','sargon'),null)
  assert.equal(command(game,0,{type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891}),null)
  run(game,120)
  const dock=game.entities.find(e=>e.type==='dock')
  assert.equal(command(game,0,{type:'train',ids:[dock.id],kind:'transport'}),null)
  run(game,200)
  const hero=game.entities.find(e=>e.unit==='sargon'),worker=game.entities.find(e=>e.id===3)
  const boat=game.entities.find(e=>e.transport)
  Object.assign(hero,{x:worker.x,z:worker.z,hp:740})
  worker.hp=10
  dock.hp-=40
  const initial=dock.hp
  run(game,9)
  assert.equal(worker.hp,10)
  step(game)
  assert.equal(worker.hp,35)
  assert.equal(hero.hp,740)
  assert.equal(dock.hp,initial)
  const guest={...worker,owner:1,hp:2},partial={...worker,hp:worker.maxHp-3}
  const group={entities:[hero,guest,partial,worker],teams:[0,1]}
  fieldCare(group)
  assert.equal(guest.hp,2)
  assert.equal(worker.hp,60)
  assert.equal(partial.hp,partial.maxHp-3)
  group.teams=[0,0]
  fieldCare(group)
  assert.equal(guest.hp,27)
  assert.equal(command(game,0,{type:'board',ids:[hero.id],target:boat.id}),null)
  run(game,30)
  assert.equal(worker.hp,60)
  assert.equal(order(game,'train','gilgamesh'),'queued')
  checkSave(save(game))
})

test('Sargon heals during an attack, resists conversion and releases the shared slot on death',()=>{
  const game=gameFor('EE')
  assert.equal(order(game,'train','sargon'),null)
  run(game,329)
  const hero=game.entities.find(e=>e.unit==='sargon')
  const enemy=game.entities.find(e=>e.owner===1&&e.type==='villager')
  const patient=game.entities.find(e=>e.owner===0&&e.type==='villager')
  Object.assign(patient,{x:hero.x-1,z:hero.z,hp:12})
  Object.assign(enemy,{x:hero.x+.5,z:hero.z})
  const priest={...enemy,id:game.nextId++,type:'priest',cooldown:0}
  game.entities.push(priest)
  assert.equal(command(game,1,{type:'convert',ids:[priest.id],target:hero.id}),'conversion')
  const hp=enemy.hp
  assert.equal(command(game,0,{type:'attack',ids:[hero.id],target:enemy.id}),null)
  step(game)
  assert.equal(hp-enemy.hp,12)
  assert.equal(patient.hp,37)
  hero.hp=0
  step(game)
  assert.equal(order(game,'train','gilgamesh'),null)
})

test('concurrent centres keep both promotion lines separate and refund the original strategist price',()=>{
  const game=gameFor('AoC',9),p=game.players[0],town=game.entities[0]
  const capital={...town,type:'capital',queue:[],id:game.nextId++,x:-24}
  game.entities.push(capital)
  const {food,gold}=p
  assert.equal(order(game,'train','bismarck'),null)
  p.epoch=10
  assert.equal(command(game,0,{type:'upgrade',kind:'brandt',ids:[capital.id]}),null)
  assert.equal(order(game,'upgrade','richthofen'),null)
  checkSave(save(game))
  run(game,60)
  const job=town.queue[0]
  assert.deepEqual([job.unit,job.trainedAs,job.total,job.left],['brandt','bismarck',320,260])
  checkSave(save(game))
  const corrupt=structuredClone(game)
  corrupt.entities[0].queue[0].trainedAs='napoleon'
  assert.throws(()=>checkSave(save(corrupt)),IncompatibleSave)
  assert.equal(order(game,'cancel','soldier'),null)
  assert.deepEqual([p.food,p.gold],[food,gold-200])
  assert.equal(order(game,'train','brandt'),null)
  checkSave(save(game))
})
