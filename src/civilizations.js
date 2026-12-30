import {kernel} from '../web/kernel.js'
import {isPlayerRole} from '../web/population.js'
import {soloMode,validChoice,modified,civilianTraining} from '../web/civilizations.js'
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
  for(const [seat,choice] of choices.entries()){
    if(choice)game.players[seat].civilization=choice
  }
  for(const e of game.entities){
    if(e.type==='villager')e.hp=e.maxHp=citizenHealth(game.players[e.owner])
  }
}

export function validCivilizations({game,replay,solo,lobby,roles,choices}){
  const {settings,players}=game
  const initial=replay?.initial?.game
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
  for(const snapshot of [game,initial]){
    if(!snapshot)continue
    for(const e of snapshot.entities){
      const p=snapshot.players[e.owner]
      if(e.type==='boat'&&!e.transport&&!e.warRaft&&e.maxHp!==modified(p,'health',kernel.boat_hp(e.level??0)))return false
      for(const job of e.queue??[]){
        if(job.kind!=='villager'&&job.kind!=='boat')continue
        const {price,ticks}=civilianTraining(p,job.kind)
        if(job.total!==ticks||!Number.isInteger(job.left)||job.left<1||job.left>ticks||
          JSON.stringify(job.paid)!==JSON.stringify(price))return false
      }
    }
  }
  return true
}
