import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {canTrainWarrior,warriors} from '../web/warriors.js'
const [warrior]=warriors
import {population} from '../web/population.js'
import {moraleFor,moraleZones} from '../web/morale.js'

const gameFor=(profile,startEpoch=3)=>createGame(2,{profile,startEpoch,stock:'deathmatch'})
const site=(g,type='town')=>g.entities.find(e=>e.owner===0&&e.type===type)
const recruit=e=>({type:'train',kind:'gilgamesh',ids:[e.id]})
const train=g=>command(g,0,recruit(site(g)))
const ticks=(g,n)=>{while(n-->0)step(g)}
const snapshot=game=>({version:1,seats:['a','b'],game})

for(const profile of ['EE','AoC']){
  test(profile+' warrior gate, price, cancellation and single reservation',()=>{
    for(const age of [2,4])assert.equal(train(gameFor(profile,age)),'epoch')
    const g=gameFor(profile),p=g.players[0],town=site(g)
    delete g.heroes
    checkSave(snapshot(g))
    assert.equal(train(g),'invalid')
    g.heroes=1
    assert.equal(command(g,0,recruit(site(g,'barracks'))),'site')
    const {food,iron}=p
    p.iron=449
    assert.equal(train(g),'resources')
    assert.equal(p.food,food)
    p.iron=iron
    const free=population(g,0).free
    assert.equal(train(g),null)
    assert.equal(population(g,0).free,free-1)
    assert.equal(train(g),'queued')
    assert.deepEqual([p.food,p.iron],[food-530,iron-450])
    assert.equal(command(g,0,{type:'cancel',ids:[town.id],kind:'soldier'}),null)
    assert.deepEqual([p.food,p.iron],[food,iron])
    town.type='capital'
    assert.equal(command(g,0,recruit(town)),null)
    ticks(g,320)
    assert.equal(g.entities.at(-1).unit,warrior.id)
    assert.equal(command(g,0,recruit(town)),'queued')
  })
  test(profile+' active queue and warrior survive reload and replay, corrupt records fail',()=>{
    const game=gameFor(profile),fog=updateVision(game)
    const data={...snapshot(game),fog,replay:recordFrom(game,fog)}
    const cmd=recruit(site(game))
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,1,cmd)
    ticks(game,319)
    assert.equal(site(game).queue[0].left,1)
    const copy=JSON.parse(JSON.stringify(data))
    checkSave(copy)
    for(const change of [g=>delete g.heroes,g=>g.heroes=1,g=>site(g).queue[0].paid.food++,
      g=>site(g).queue.push({...site(g).queue[0]}),g=>site(g).queue[0].left=0]){
      const bad=structuredClone(copy)
      change(bad.game)
      assert.throws(()=>checkSave(bad),IncompatibleSave)
    }
    step(copy.game)
    checkSave(copy)
    assert.equal(checksum(copy.game),checksum(replay(copy.replay,320)))
    const hero=copy.game.entities.at(-1)
    assert.deepEqual([hero.hp,hero.maxHp,hero.unit],[1275,1275,'gilgamesh'])
    assert.equal(playerView(copy.game,0,fog[0]).heroes,2)
    assert.equal(command(copy.game,0,{type:'attribute',ids:[hero.id],kind:'attack'}),'invalid')
    assert.equal(canTrainWarrior(copy.game,0),false)
    hero.hp++
    assert.throws(()=>checkSave(copy),IncompatibleSave)
  })
  test(profile+' warrior attacks, rejects conversion, loses influence on death',()=>{
    const game=gameFor(profile)
    assert.equal(train(game),null)
    ticks(game,320)
    const hero=game.entities.at(-1)
    const enemy=game.entities.find(e=>e.owner===1&&e.type==='villager')
    Object.assign(enemy,{x:hero.x+.5,z:hero.z})
    const priest={...enemy,id:game.nextId++,type:'priest',cooldown:0}
    game.entities.push(priest)
    assert.equal(command(game,1,{type:'convert',ids:[priest.id],target:hero.id}),'conversion')
    const hp=enemy.hp
    assert.equal(command(game,0,{type:'attack',ids:[hero.id],target:enemy.id}),null)
    step(game)
    assert.equal(hp-enemy.hp,41)
    hero.hp=0
    step(game)
    assert.ok(canTrainWarrior(game,0))
  })
}
test('warrior leadership uses the strongest source in a closed circle and excludes ships',()=>{
  const h={id:1,type:'soldier',unit:'gilgamesh',hp:100,owner:0,x:0,z:0}
  const land={...h,id:2,unit:'spearman',x:8}
  const zones=moraleZones([h,{...h,id:3}])
  assert.equal(moraleFor(zones,land),2)
  assert.equal(moraleFor(zones,{...land,z:.001}),0)
  assert.equal(moraleFor(zones,{...land,type:'boat'}),0)
  assert.equal(moraleFor(zones,{...land,owner:1}),0)
  const town={owner:0,x:0,z:0,radius:10,level:4}
  for(const order of [[town,...zones],[...zones,town]])assert.equal(moraleFor(order,land),4)
  const current=moraleZones([h])
  h.hp=0
  assert.equal(moraleFor(current,land),0)
})

for(const profile of ['EE','AoC'])test(profile+' embarked warrior reserves the role without projecting morale ashore',()=>{
  const game=gameFor(profile)
  assert.equal(train(game),null)
  assert.equal(command(game,0,{type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891}),null)
  ticks(game,120)
  assert.equal(command(game,0,{type:'train',kind:'transport',ids:[site(game,'dock').id]}),null)
  ticks(game,200)
  const hero=game.entities.find(e=>e.unit===warrior.id)
  const ship=game.entities.find(e=>e.transport)
  const worker=game.entities.find(e=>e.id===3)
  Object.assign(hero,{x:worker.x,z:worker.z})
  assert.equal(moraleFor(moraleZones(game.entities),worker),2)
  assert.equal(command(game,0,{type:'board',ids:[hero.id],target:ship.id}),null)
  assert.equal(moraleFor(moraleZones(game.entities),worker),0)
  assert.equal(train(game),'queued')
  checkSave(snapshot(game))
  const copy=structuredClone(game)
  copy.entities.push({...hero,id:copy.nextId++})
  assert.throws(()=>checkSave(snapshot(copy)),IncompatibleSave)
})
