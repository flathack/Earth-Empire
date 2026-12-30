import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {warriors,warriorRank,canTrainWarrior,nextWarrior} from '../web/warriors.js'
import {catalogue} from '../web/army.js'
import {moraleFor,moraleZones} from '../web/morale.js'
import {damage} from '../src/damage.js'

const gameFor=(profile,startEpoch)=>createGame(2,{profile,startEpoch,stock:'deathmatch'})
const site=game=>game.entities.find(e=>e.type==='town'&&e.owner===0)
const order=(game,type,kind,building=site(game))=>command(game,0,{type,kind,ids:[building.id]})
const run=(game,n)=>{while(n-->0)step(game)}
const save=game=>({game,version:1,seats:['a','b']})
const current=g=>g.entities.find(e=>e.owner===0&&warriors.some(w=>w.id===e.unit))
const health=[1275,1800,2250,2775,3270,3750,4245,4740,5235,5730,5600,6075,8100]
const attack=[41,46,52,60,90,110,140,150,160,180,230,360,360]

for(const profile of ['EE','AoC']){
  const last=profile==='EE'?14:15
  test(profile+' late starts grant exactly the current warrior with the correct training and combat values',()=>{
    for(let epoch=3;epoch<=last;epoch++){
      const g=gameFor(profile,epoch),p=g.players[0],w=warriors[epoch-3]
      assert.equal(warriorRank(g,0),epoch)
      assert.equal(nextWarrior(g,0),undefined)
      assert.equal(catalogue(profile).byId.get(w.id),w)
      assert.equal(damage(profile,w.object,32),attack[epoch-3])
      const [food,iron,ticks]=epoch<10?[530,450,320]:epoch<13?[600,500,360]:epoch<15?[675,560,360]:[750,600,370]
      assert.equal(order(g,'train',w.id),null)
      assert.deepEqual([p.food,p.iron,site(g).queue[0].total],[15000-food,10000-iron,ticks])
      run(g,ticks)
      const hero=current(g)
      assert.equal(hero.hp,health[epoch-3])
      assert.equal(moraleFor(moraleZones(g.entities),hero),2)
      assert.equal(canTrainWarrior(g,0),false)
      checkSave(save(g))
    }
    assert.equal(catalogue(profile).byId.has('sato'),profile==='AoC')
  })
  test(profile+' every paid step preserves wounded heroes, gold, duration and replay identity',()=>{
    const g=gameFor(profile,3)
    assert.equal(order(g,'train','gilgamesh'),null)
    run(g,320)
    const hero=current(g),p=g.players[0]
    hero.hp=777
    for(let epoch=4;epoch<=last;epoch++){
      const next=warriors[epoch-3],before=hero.hp,max=hero.maxHp,gold=p.gold
      assert.equal(order(g,'upgrade',next.id),'epoch')
      p.epoch=epoch
      assert.equal(nextWarrior(g,0),next)
      assert.equal(order(g,'upgrade',next.id,g.entities[1]),'site')
      const fog=updateVision(g),data={...save(g),fog,replay:recordFrom(g,fog)}
      const cmd={type:'upgrade',kind:next.id,ids:[site(g).id]}
      assert.equal(command(g,0,cmd),null)
      recordOrder(data,0,1,cmd)
      assert.equal(command(g,0,cmd),'queued')
      assert.equal(p.gold,gold-(epoch===15?125:100))
      run(g,59)
      assert.equal(hero.unit,next.previous)
      const loaded=JSON.parse(JSON.stringify(data))
      checkSave(loaded)
      step(loaded.game)
      step(g)
      assert.equal(hero.unit,next.id)
      assert.equal(current(g),hero)
      assert.equal(hero.hp,Math.round(before*health[epoch-3]/max))
      assert.equal(checksum(g),checksum(loaded.game))
      assert.equal(checksum(g),checksum(replay(data.replay,g.tick)))
      checkSave(data)
    }
    assert.equal(nextWarrior(g,0),undefined)
  })
  test(profile+' parallel centres upgrade queued recruits and refund the original price',()=>{
    const g=gameFor(profile,9),p=g.players[0],town=site(g)
    const capital={...town,type:'capital',queue:[],id:g.nextId++,x:-24}
    g.entities.push(capital)
    const {food,iron,gold}=p
    assert.equal(order(g,'train','napoleon'),null)
    p.epoch=10
    assert.equal(order(g,'upgrade','richthofen',capital),null)
    assert.equal(order(g,'upgrade','richthofen'),'queued')
    run(g,60)
    const job=town.queue[0]
    assert.deepEqual([job.unit,job.trainedAs,job.total,job.left],['richthofen','napoleon',320,260])
    checkSave(save(g))
    const continued=structuredClone(g)
    run(continued,260)
    assert.equal(current(continued).unit,'richthofen')
    assert.equal(order(g,'cancel','soldier'),null)
    assert.deepEqual([p.food,p.iron,p.gold],[food,iron,gold-100])
    assert.equal(order(g,'train','napoleon'),'epoch')
    assert.equal(order(g,'train','richthofen'),null)
    assert.equal(town.queue[0].total,360)
  })
  test(profile+' promotion reaches embarked heroes and does not create an extra recruitment slot',()=>{
    const g=gameFor(profile,3)
    assert.equal(order(g,'train','gilgamesh'),null)
    assert.equal(command(g,0,{type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891}),null)
    run(g,120)
    assert.equal(order(g,'train','transport',g.entities.find(e=>e.type==='dock')),null)
    run(g,200)
    const hero=current(g),boat=g.entities.find(e=>e.transport),worker=g.entities.find(e=>e.id===3)
    Object.assign(hero,{x:worker.x,z:worker.z,hp:850})
    assert.equal(command(g,0,{type:'board',ids:[hero.id],target:boat.id}),null)
    g.players[0].epoch=4
    assert.equal(order(g,'upgrade','hannibal'),null)
    run(g,60)
    assert.equal(boat.passengers[0],hero)
    assert.deepEqual([hero.hp,hero.maxHp,hero.unit],[1200,1800,'hannibal'])
    assert.equal(order(g,'train','hannibal'),'queued')
    checkSave(save(g))
  })
}
test('legacy heroes stay copper only, skipped tiers and incorrect payments fail closed',()=>{
  const g=gameFor('EE',3)
  g.heroes=1
  assert.equal(order(g,'train','gilgamesh'),null)
  run(g,320)
  g.players[0].epoch=5
  assert.equal(order(g,'upgrade','hannibal'),'epoch')
  checkSave(save(g))
  g.heroes=2
  assert.equal(order(g,'upgrade','caesar'),'epoch')
  assert.equal(order(g,'upgrade','hannibal'),null)
  checkSave(save(g))
  for(const change of [h=>site(h).queue[0].paid.gold++,h=>site(h).queue[0].left=61,
    h=>h.players[0].upgrades.push('caesar'),h=>current(h).unit='hannibal',
    h=>site(h).queue.push({...site(h).queue[0]}),h=>h.heroes=1]){
    const bad=structuredClone(g)
    change(bad)
    assert.throws(()=>checkSave(save(bad)),IncompatibleSave)
  }
  assert.equal(order(g,'cancel','upgrade'),null)
  assert.equal(g.players[0].gold,10000)
})
