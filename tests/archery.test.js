import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {archery} from '../web/archery.js'
import {productionOptions} from '../web/army.js'
import {population} from '../web/population.js'

function issue(game,site,type,kind){
  return command(game,0,{type,kind,ids:[site.id],x:-16,z:9})
}
function range(game){
  const p=game.players[0],wood=p.wood
  const worker=game.entities.find(e=>e.type==='villager')
  assert.equal(issue(game,worker,'build','archery'),null)
  assert.equal(p.wood,wood-225)
  const site=game.entities.at(-1)
  assert.equal(site.buildLeft,90)
  assert.equal(issue(game,site,'train',productionOptions(game.settings,p,site.type).train[0].id),'site')
  for(let i=0;i<200&&site.buildLeft;i++)step(game)
  assert.equal(site.hp,game.settings.startEpoch>4?1875:1250)
  return site
}

test('range construction is limited to epochs II to VI',()=>{
  for(const startEpoch of [1,7,14]){
    const game=createGame(2,{startEpoch})
    assert.equal(issue(game,game.entities.find(e=>e.type==='villager'),'build','archery'),'epoch')
  }
})

for(const profile of ['EE','AoC'])test(profile+' range recruits all archers including mounted types with their own cost, duration and health',()=>{
  for(const unit of archery){
    const game=createGame(2,{profile,startEpoch:unit.from,stock:'deathmatch'})
    const p=game.players[0],site=range(game),before={...p}
    assert.equal(issue(game,game.entities[1],'train',unit.id),'invalid')
    assert.equal(issue(game,site,'train','soldier'),'site')
    assert.equal(issue(game,site,'train',unit.id),null,unit.id)
    for(const k of ['food','wood','gold','iron'])assert.equal(p[k],before[k]-(unit.price[k]??0),unit.id+' '+k)
    for(let i=0;i<unit.ticks;i++)step(game)
    assert.equal(game.entities.at(-1).unit,unit.id)
    assert.equal(game.entities.at(-1).hp,unit.hp)
  }
})

test('archery upgrades apply to existing troops',()=>{
  const game=createGame(2,{startEpoch:2,stock:'deathmatch'})
  const site=range(game),p=game.players[0]
  assert.equal(issue(game,site,'train','slinger'),null)
  for(let i=0;i<76;i++)step(game)
  const soldier=game.entities.at(-1)
  for(const id of ['bowman','composite-bow','longbow']){
    const unit=archery.find(u=>u.id===id)
    p.epoch=unit.from
    assert.equal(issue(game,site,'upgrade',id),null)
    for(let i=0;i<unit.upgrade.ticks;i++)step(game)
    assert.equal(soldier.unit,id)
    assert.equal(issue(game,site,'train',unit.previous),'invalid')
    const {train,upgrade}=productionOptions(game.settings,p,site.type)
    assert.ok([...train,...upgrade].every(u=>u.population<=2))
  }
})

for(const profile of ['EE','AoC'])test(profile+' v1 mounted archers take two population slots and upgrade to cavalry without attribute ranks',()=>{
  const game=createGame(2,{profile,startEpoch:4,stock:'deathmatch'})
  const site=range(game),p=game.players[0]
  game.attributes=1
  const free=200-6
  assert.equal(issue(game,site,'train','elephant-archer'),null)
  assert.equal(population(game,0).reserved,2)
  assert.equal(issue(game,site,'cancel','soldier'),null)
  assert.equal(population(game,0).reserved,0)
  assert.equal(issue(game,site,'train','chariot-archer'),null)
  assert.equal(population(game,0).free,free-2)
  for(let i=0;i<76;i++)step(game)
  const chariot=game.entities.at(-1)
  assert.equal(chariot.unit,'chariot-archer')
  assert.equal(chariot.hp,180)
  assert.equal(command(game,0,{type:'attribute',ids:[chariot.id],kind:'health'}),'invalid')
  p.epoch=6
  assert.equal(issue(game,site,'upgrade','cavalry-archer'),null)
  for(let i=0;i<116;i++)step(game)
  assert.equal(chariot.unit,'cavalry-archer')
  assert.deepEqual([chariot.hp,chariot.maxHp],[275,275])
  assert.equal(issue(game,site,'train','chariot-archer'),'invalid')
  assert.equal(issue(game,site,'train','cavalry-archer'),null)
  assert.equal(issue(game,site,'train','elephant-archer'),'invalid')
})
