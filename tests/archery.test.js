import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {archery} from '../web/archery.js'
import {productionOptions} from '../web/army.js'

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

for(const profile of ['EE','AoC'])test(profile+' range recruits foot archers with their own cost, duration and health',()=>{
  for(const unit of archery.filter(u=>u.population===1)){
    const game=createGame(2,{profile,startEpoch:unit.from,stock:'deathmatch'})
    const p=game.players[0],site=range(game),before={...p}
    assert.equal(issue(game,game.entities[1],'train',unit.id),'invalid')
    assert.equal(issue(game,site,'train','soldier'),'site')
    assert.equal(issue(game,site,'train',unit.id),null,unit.id)
    assert.equal(p.gold,before.gold-unit.price.gold)
    assert.equal(p.wood,before.wood-unit.price.wood)
    for(let i=0;i<unit.ticks;i++)step(game)
    assert.equal(game.entities.at(-1).unit,unit.id)
    assert.equal(game.entities.at(-1).hp,unit.hp)
  }
})

test('archery upgrades apply to existing troops and do not unlock mounts',()=>{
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
    assert.ok([...train,...upgrade].every(u=>u.population===1))
  }
})
