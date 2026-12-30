import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame} from '../src/sim.js'
import {population} from '../web/population.js'
import {productionBlock} from '../web/production-hud.js'
import {civilianTraining} from '../web/civilizations.js'
import {templeTraining} from '../web/faith.js'
import {strategists,warriors} from '../web/warriors.js'
import {frigateStatsFor} from '../web/navy.js'
import {ferryStats} from '../web/cargo.js'

const recruits=[
  ['town','villager',p=>civilianTraining(p,'villager').price],
  ['town','hannibal',()=>warriors[1].price],
  ['town','alexander',()=>strategists[1].price],
  ['temple','priest',p=>templeTraining(p,'priest').price],
  ['temple','prophet',p=>templeTraining(p,'prophet').price],
  ['dock','boat',p=>civilianTraining(p,'boat').price],
  ['dock','transport',(_,g)=>({wood:ferryStats(g,0).wood})],
  ['dock','warRaft',p=>frigateStatsFor(p,p.frigateLevel??0).price]
]
for(const profile of ['EE','AoC'])for(const [siteType,kind,quote] of recruits){
  test(profile+' '+kind+' shortage, capacity, full queue, exact payment and cancellation match the HUD',()=>{
    const game=createGame(2,{profile,startEpoch:4,worldLimit:100})
    const p=game.players[0]
    const site=game.entities.find(e=>e.owner===0&&e.type==='town')
    site.type=siteType
    const price=quote(p,game)
    const preview=()=>productionBlock(p,price,site.queue.length,false,1,population(game,0).free)
    const tryOrder=reason=>{
      assert.equal(preview()?.reason??null,reason)
      assert.equal(command(game,0,{type:'train',kind,ids:[site.id]}),reason)
    }
    const balance=()=>Object.fromEntries(Object.keys(price).map(k=>[k,p[k]]))
    Object.assign(p,price)
    for(const key of Object.keys(price)){
      if(!price[key])continue
      p[key]-=.25
      assert.deepEqual(preview().missing,[key])
      tryOrder('resources')
      p[key]+=.25
    }
    const n=game.entities.length
    const free=population(game,0).free
    for(let i=0;i<free;i++)game.entities.push({type:'villager',owner:0,id:game.nextId++,hp:1})
    tryOrder('population')
    site.queue=Array.from({length:8},()=>({kind:'villager'}))
    tryOrder('queue')
    game.entities.length=n
    site.queue=[]
    tryOrder(null)
    assert.ok(Object.values(balance()).every(n=>n===0))
    assert.equal(population(game,0).free,free-1)
    assert.equal(command(game,0,{type:'cancel',kind:site.queue[0].kind,ids:[site.id]}),null)
    assert.deepEqual(balance(),price)
    assert.equal(population(game,0).free,free)
    assert.equal(preview(),null)
  })
}
