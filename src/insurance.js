import {quoteHunter} from './hunters.js'
import {kernel} from '../web/kernel.js'
import {buildPrice} from '../web/construction.js'
import {isBuilding} from '../web/building-stats.js'
import {isTown} from '../web/civic.js'
import {civilianTraining,troopTraining} from '../web/civilizations.js'
import {specialist,templeTraining} from '../web/faith.js'
import {ferryStats} from '../web/cargo.js'
import {frigateStatsFor} from '../web/navy.js'
import {catalogue} from '../web/army.js'

// Store only the original product identity. Refit and promotion costs never
// increase a claim. This preset cannot also have the metallurgy substitution.
export function insuredPrice(game,e){
  const p=game.players[e.owner],kind=e.insured
  if(p?.insurance!==1||typeof kind!=='string')return
  if(e.type==='soldier'){
    const {byId}=catalogue(game.settings.profile)
    let troop=byId.get(e.unit)
    while(troop&&troop.id!==kind){
      if(!troop.previous||troop.from<=game.settings.startEpoch)return
      troop=byId.get(troop.previous)
    }
    if(troop)return troop.hero?troop.price:troopTraining(p,troop).price
    return
  }
  if(e.type==='boat'){
    if(e.transport)return kind==='transport'?{wood:ferryStats(game,e.owner).wood}:undefined
    if(e.hunter)return kind==='hunter'?quoteHunter(game,p)?.price:undefined
    if(e.warRaft)return kind==='warRaft'?frigateStatsFor(p,0).price:undefined
  }
  if(e.type==='gate'&&kind==='wall'&&e.buildTotal!==undefined)return buildPrice(kind,p,game.forts)
  if(kind!==(isTown(e.type)?'settlement':e.type))return
  if(kind==='villager'||kind==='boat')return civilianTraining(p,kind).price
  if(specialist(kind))return templeTraining(p,kind).price
  if(isBuilding(e.type)&&e.buildTotal!==undefined)return buildPrice(kind,p,game.forts)
}

export function settleLoss(game,e){
  const p=game.players[e.owner]
  const price=e.insured&&insuredPrice(game,e)
  if(price)for(const [key,amount] of Object.entries(price)){
    p[key]+=kernel.insurance_refund(p.insurance,game.settings.profile==='AoC',p.civilization.preset,amount)
  }
  for(const passenger of e.passengers??[])settleLoss(game,passenger)
}
