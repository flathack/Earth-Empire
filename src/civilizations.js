import {reconPreset} from '../web/recon.js'
import {palisadesPreset} from '../web/palisades.js'
import {flamingPreset} from '../web/flaming.js'
import {camouflageWait} from '../web/camouflage.js'
import {emissaryRadius} from '../web/emissaries.js'
import {insurancePreset} from '../web/insurance.js'
import {metallurgyPreset} from '../web/metallurgy.js'
import {buildTicks} from '../web/construction.js'
import {isTown,civic,expansionist,foundation,explorationPreset} from '../web/civic.js'
import {buildingHealth,isBuilding,scaledHealth} from '../web/building-stats.js'
import {isFort} from '../web/forts.js'
import {kernel} from '../web/kernel.js'
import {isPlayerRole} from '../web/population.js'
import {catalogue} from '../web/army.js'
import {equip} from './army.js'
import {thirdWord,troopTraining,soloMode,validChoice,modified,civilianTraining} from '../web/civilizations.js'
import {citizenHealth} from './medicine.js'

export function canChoose(roles,player,seat,locked){
  return Number.isInteger(seat)&&seat>=0&&seat<roles.length&&
    kernel.civ_can_edit(player,seat,roles[seat]==='human',roles[seat]==='computer',locked)
}

export function completeChoices(settings,roles,choices){
  return Array.isArray(choices)&&choices.length===roles.length&&roles.every((role,i)=>
    isPlayerRole(role)?validChoice(settings,choices[i]):choices[i]===null)
}

// Apply once to the cloned starting state, before recording the replay.
// A failed save must leave both the preview and the previous votes intact.
export function applyChoices(game,choices){
  // A lobby restored from an older server may receive a new range choice.
  if(choices.some(c=>c?.version>=19))game.ballistics=2
  if(choices.some(c=>c&&expansionist(game.settings.profile,c.preset,3)))game.construction=3
  for(const [seat,choice] of choices.entries()){
    if(choice)game.players[seat].civilization=choice
    if(choice&&game.faith>=7&&game.ballistics&&flamingPreset(game.settings.profile,choice.preset))game.players[seat].flaming=1
    if(choice&&camouflageWait(game.settings.profile,choice.preset))game.players[seat].camouflage=1
    if(choice&&emissaryRadius(game.settings.profile,choice.preset))game.players[seat].emissaries=1
    if(choice&&insurancePreset(game.settings.profile,choice.preset))game.players[seat].insurance=1
    if(choice&&metallurgyPreset(game.settings.profile,choice.preset))game.players[seat].metallurgy=1
    if(choice&&explorationPreset(game.settings.profile,choice.preset))game.players[seat].exploration=1
    if(choice&&reconPreset(game.settings.profile,choice.preset))game.players[seat].recon=1
    if(choice&&palisadesPreset(game.settings.profile,choice.preset))game.players[seat].palisades=1
  }
  for(const e of game.entities){
    const player=game.players[e.owner]
    if(player?.civilization?.version>=17&&isBuilding(e.type)){
      const max=buildingHealth(e.type,player,game.forts)
      e.hp=scaledHealth(e.hp,e.maxHp,max)
      e.maxHp=max
    }
    if(e.type==='villager')e.hp=e.maxHp=citizenHealth(player)
    if(e.type==='soldier'&&player?.civilization?.version>=8){
      const unit=catalogue(game.settings.profile).byId.get(e.unit)
      if(unit)equip(e,unit,0,player)
    }
  }
}

function validTroopJob(job,p,startEpoch,unit,byId){
  if(!unit)return false
  let offer
  if(job.kind==='upgrade'&&job.trainedAs===undefined)offer=unit.upgrade
  else if(job.kind==='soldier'){
    // A second production site can finish an upgrade while the old type is queued.
    // Check the whole lineage, including consecutive upgrades.
    let paid=unit
    if(job.trainedAs!==undefined){
      if(job.trainedAs===unit.id)return false
      while(paid.id!==job.trainedAs){
        if(!paid.previous||paid.from<=startEpoch||!p.upgrades?.includes(paid.id))return false
        paid=byId.get(paid.previous)
      }
    }
    offer=troopTraining(p,paid)
  }
  return !!offer&&job.total===offer.ticks&&Number.isInteger(job.left)&&job.left>0&&job.left<=job.total&&
    !!job.paid&&Object.keys(job.paid).length===Object.keys(offer.price).length&&
    Object.entries(offer.price).every(([key,n])=>job.paid[key]===n)
}

export function validCivilizations({game,replay,solo,lobby,roles,choices}){
  const {settings,players}=game
  const initial=replay?.initial?.game
  if(game.construction===3&&!players.some((_,seat)=>foundation(game,seat)==='town'))return false
  const absent=g=>g.players.every(p=>p?.civilization===undefined)
  if(!settings?.civilizations||lobby){
    if(!absent(game)||initial&&!absent(initial))return false
    if(!settings?.civilizations)return choices===undefined
    return Array.isArray(choices)&&choices.length===players.length&&
      choices.every((c,i)=>c===null||isPlayerRole(roles?.[i])&&validChoice(settings,c))
  }
  if(choices!==undefined||!game.medicine||(!solo&&!game.teams)||!Array.isArray(game.roles))return false
  const picks=players.map(p=>p?.civilization??null)
  if(solo?soloMode(settings.profile,picks)!==settings.civilizations:!completeChoices(settings,game.roles,picks))return false
  if(initial&&(!initial.medicine||JSON.stringify(initial.players.map(p=>p?.civilization??null))!==JSON.stringify(picks)))return false
  if(!['EE','AoC'].includes(settings.profile))return false
  const {byId,list,range}=catalogue(settings.profile)
  for(const snapshot of [game,initial]){
    if(!snapshot)continue
    if(snapshot.ballistics!==2&&picks.some(c=>c?.version>=19))return false
    for(const e of snapshot.entities){
      const p=snapshot.players[e.owner]
      if(snapshot.construction===3&&p){
        const direct=foundation(snapshot,e.owner)==='town'
        if(direct&&e.type==='settlement')return false
        if(e.type==='town'&&e.buildLeft&&(!direct||e.staff!==civic.town.min||e.queue?.length))return false
      }
      if(p?.civilization?.version>=17&&isBuilding(e.type)&&!isFort(e.type)){
        if(p.civilization.version>=18&&(e.buildTotal!==undefined||e.buildLeft||e.planned)){
          const total=buildTicks(isTown(e.type)?'settlement':e.type,p,snapshot.forts)
          if(e.buildTotal!==total||!Number.isInteger(e.buildLeft)||e.buildLeft<0||e.buildLeft>total)return false
        }
        if(e.maxHp!==buildingHealth(e.type,p,snapshot.forts)||!(e.hp>0&&e.hp<=e.maxHp))return false
      }
      if(e.type==='boat'&&!e.transport&&!e.warRaft&&!e.hunter){
        if(e.maxHp!==modified(p,'health',kernel.boat_hp(e.level??0)))return false
        const effort=e.order?.effort
        if(effort!==undefined&&(e.order.type!=='gather'||!Number.isInteger(effort)||effort<0||
          effort>=2**32||!kernel.boat_valid_effort(effort,thirdWord(p?.civilization?.mask))))return false
      }
      for(const job of e.queue??[]){
        const unit=byId.get(job.unit)
        const version=p?.civilization?.version
        const site=range.includes(unit)?'archery':list.includes(unit)?'barracks':null
        if((version>=3||p?.insurance===1)&&(e.type==='archery'||site==='archery')||
           (version>=8||p?.insurance===1)&&(e.type==='barracks'||site==='barracks')){
          if(e.type!==site||!validTroopJob(job,p,settings.startEpoch,unit,byId))return false
          continue
        }
        if(job.kind!=='villager'&&job.kind!=='boat')continue
        const {price,ticks}=civilianTraining(p,job.kind)
        if(job.total!==ticks||!Number.isInteger(job.left)||job.left<1||job.left>ticks||
          JSON.stringify(job.paid)!==JSON.stringify(price))return false
      }
    }
  }
  return true
}
