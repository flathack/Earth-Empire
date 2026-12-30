import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame} from '../src/sim.js'
import {productionOptions} from '../web/army.js'
import {population,populationCost} from '../web/population.js'
import {troopTraining} from '../web/civilizations.js'
import {productionBlock,productionButtons} from '../web/production-hud.js'

for(const profile of ['EE','AoC'])for(const kind of ['stable','archery','barracks','siege']){
  test(profile+' '+kind+' production locks agree with the host for recruitment and upgrades',()=>{
    const game=createGame(2,{profile,startEpoch:3,stock:'deathmatch'})
    const p=game.players[0],site=game.entities.find(e=>e.type==='barracks'&&e.owner===0)
    site.type=kind
    let recruited=false,upgraded=false
    for(let epoch=3;epoch<=14;epoch++){
      p.epoch=epoch
      const menu=productionOptions(game.settings,p,kind,kind==='stable'?game.stable:game.siege)
      for(const type of ['train','upgrade']){
        const unit=menu[type][0]
        if(!unit||(type==='train'?recruited:upgraded))continue
        const upgrade=type==='upgrade'
        const {price}=upgrade?unit.upgrade:troopTraining(p,unit)
        const order={type,ids:[site.id],kind:unit.id}
        const preview=()=>productionBlock(p,price,site.queue.length,
          upgrade&&site.queue.some(j=>j.unit===unit.id&&j.kind==='upgrade'),
          upgrade?0:populationCost(unit.id),population(game,0).free)
        const check=reason=>{
          assert.equal(preview()?.reason??null,reason)
          assert.equal(command(game,0,order),reason)
        }
        const key=Object.keys(price).find(k=>price[k]>0)
        const saved={...p}
        p[key]=price[key]-.25
        check('resources')
        site.queue=Array.from({length:8},()=>({kind:'soldier'}))
        check('queue')
        site.queue=[]
        Object.assign(p,price)
        check(null)
        if(upgrade){
          upgraded=true
          check('queued')
        }else recruited=true
        site.queue=[]
        Object.assign(p,saved)
      }
    }
    assert.ok(recruited&&upgraded)
  })
}

test('population and resource warnings reflect actual seats and change in place after delivery',()=>{
  const price={food:48,gold:32}
  const p={food:10.1,gold:0,wood:0,iron:0,stone:0}
  const button={dataset:{},firstElementChild:{dataset:{}},setAttribute(key,v){this[key]=v}}
  const deck=productionButtons(r=>r,{food:'Food',gold:'Gold'})
  deck.military(button,price,false,'2 seats',p,0,2,1)
  assert.equal(button.dataset.blocked,'population')
  assert.equal(button.disabled,true)
  deck.clear()
  deck.military(button,price,false,'2 seats',p,0,2,2)
  assert.equal(button['aria-description'],'resources · 38 Food + 32 Gold · 2 seats')
  p.food=48
  deck.update(p,0)
  assert.equal(button.firstElementChild.dataset.reason,'resources · 32 Gold')
  p.gold=32
  deck.update(p,0)
  assert.equal(button.disabled,false)
  assert.equal(button.dataset.blocked,'')
  assert.equal(button.title,'2 seats')
})
