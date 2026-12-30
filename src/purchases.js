import {kernel} from '../web/kernel.js'
import {warriors,warriorRank,canTrainWarrior,nextWarrior} from '../web/warriors.js'
import {populationCost} from '../web/population.js'
import {remainingPlaces} from './workforce.js'
import {civilianTraining,troopTraining} from '../web/civilizations.js'
import {barracksOptions,defaultTroop,canBuildStable,productionOptions,catalogue} from '../web/army.js'
import {damage} from './damage.js'
import {costs} from './sim.js'

const resources=['food','wood','stone','gold','iron']
const price=offer=>offer&&resources.map(k=>offer[k]??null)
const encoder=new TextEncoder(),decoder=new TextDecoder()

function decide(market){
  const bytes=encoder.encode(JSON.stringify(market))
  const ptr=kernel.purchase_buffer(bytes.length)
  new Uint8Array(kernel.memory.buffer,ptr,bytes.length).set(bytes)
  const size=kernel.purchase_plan()
  if(!size)throw new Error('Invalid production market')
  const result=kernel.purchase_buffer(0)
  return JSON.parse(decoder.decode(new Uint8Array(kernel.memory.buffer,result,size)))
}

// Resolve catalogue data from an already filtered player view. Only the Rust
// planner can spend the remaining funds or change the order of purchases.
export function purchaseOrders({view,player,town,barracks,stable,own,workers,troops,level,
  next,required,raid,enemy,visible,aboard},funds,result){
  const p=view.players[player],profile=view.settings?.profile
  const ready=barracks.filter(b=>!b.buildLeft)
  const slots=ready.filter(b=>!b.queue.length)
  const strength=troops.length+aboard+ready.reduce((n,b)=>n+b.queue.filter(j=>j.kind==='soldier').length,0)
  const free=remainingPlaces(view,player,result)
  let hero,promotion=false
  if(town&&!town.queue.length&&[2,3,4,5].includes(view.heroes)&&p.epoch>=3&&p.researched){
    const upgrade=nextWarrior(view,player)
    if(upgrade){
      if(!own.some(e=>e.queue?.some(j=>j.kind==='upgrade'&&j.unit===upgrade.id))){
        hero=upgrade
        promotion=true
      }
    }else if(free>0&&canTrainWarrior(view,player))hero=warriors[warriorRank(view,player)-3]
  }
  let stableUpgrade,rider
  if(view.stable&&stable&&!stable.buildLeft&&!stable.queue.length&&canBuildStable(p)){
    const options=productionOptions(view.settings,p,'stable',view.stable)
    stableUpgrade=options.upgrade.find(u=>troops.some(t=>t.unit===u.previous))
    if(free>0){
      const ranged=options.train.find(u=>u.range>1)
      const escort=options.train.find(u=>u.gear==='spear'&&u.range<=1&&enemy)??options.train[0]
      rider=ranged&&!troops.some(t=>t.unit===ranged.id)?ranged:escort
    }
  }
  const fallback=p.upgrades&&defaultTroop(profile,p)
  const options=p.upgrades?barracksOptions(profile,p):{train:[],upgrade:[]}
  const offers=options.upgrade
  const busy=new Set(barracks.flatMap(b=>b.queue.filter(j=>j.kind==='upgrade').map(j=>j.unit)))
  const upgrades=offers.filter(u=>!busy.has(u.id)&&troops.some(t=>t.unit===u.previous))
  const target=fallback&&enemy&&catalogue(profile).byId.get(enemy.unit)
  const counters=target?options.train.map(u=>[
    kernel.expedition_score(damage(profile,u.object,target.object),damage(profile,target.object,u.object),u.interval,u.hp),
    price(u.price)
  ]):[]
  const plan=decide({
    free,rider_places:rider?populationCost(rider.id):0,
    funds:resources.map(k=>funds[k]??0),epoch:p.epoch,workers:workers.length,strength,limit:level.limit,
    raid:!!raid,visible:!!visible.length,town:!!town,idle:!!town&&!town.queue.length,
    advancing:!!town?.queue.some(j=>j.kind==='advance'),sites:barracks.length,ready:ready.length,
    slots:slots.length,required,advance:price(next?.price),research:price(!p.researched?costs.research:null),
    citizen:price(civilianTraining(p,'villager').price),hero:price(promotion?hero.upgrade.price:hero?.price),
    promotion,stable_upgrade:price(stableUpgrade?.upgrade.price),
    rider:price(rider&&view.stable>=2?troopTraining(p,rider).price:rider?.price),
    fallback:price(fallback?.price??costs.soldier),counters,upgrades:upgrades.map(u=>price(u.upgrade.price))
  })
  resources.forEach((key,i)=>{funds[key]=plan.funds[i]})
  const troop=plan.counter===null?fallback:options.train[plan.counter]
  let slot=0
  function order(site,type,kind){
    const cmd={type,ids:[site.id]}
    if(kind)cmd.kind=kind
    result.push(cmd)
  }
  for(const action of plan.orders){
    switch(action){
      case 'Research':order(town,'research');break
      case 'Hero':order(town,promotion?'upgrade':'train',hero.id);break
      case 'Advance':order(town,'advance');break
      case 'Citizen':order(town,'train','villager');break
      case 'StableUpgrade':order(stable,'upgrade',stableUpgrade.id);break
      case 'Rider':order(stable,'train',rider.id);break
      case 'Soldier':order(slots[slot++],'train',troop?.id??'soldier');break
      default:order(slots[slot++],'upgrade',upgrades[action.Upgrade].id)
    }
  }
  return {troop,offers}
}
