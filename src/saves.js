import {plainsLayout} from './plains.js'
import {connectedRole,opposingTeams,validTeams} from './lobby.js'
import {renameSync,writeFileSync} from 'node:fs'
import {rules} from './replay.js'
import {settingsFor} from '../web/epochs.js'

export const interval=100,slots=3
export class IncompatibleSave extends Error {}

// Read old rooms without role metadata, but never silently turn a recorded
// computer into a claimable seat or attach a saved key to a closed slot.
function validRoster({lobby,roles,game,seats,solo,replay}){
  const initial=replay?.initial?.game?.roles
  if(roles===undefined&&game.roles===undefined&&initial===undefined)
    return !(game.settings?.difficulty&&(solo||game.teams))
  const waiting=lobby!==undefined
  const roster=waiting?roles:game.roles
  if(solo){
    return !waiting&&roles===undefined&&seats.length===2&&seats[1]==='computer'&&
      game.roles?.[0]==='human'&&game.roles?.[1]==='computer'&&Array.isArray(game.roles)&&
      game.roles.length===2&&(!replay||JSON.stringify(initial)===JSON.stringify(game.roles))
  }
  if(!Array.isArray(roster)||roster.length!==seats.length||!connectedRole(roster[0]))return false
  if(waiting){
    if(game.roles!==undefined||initial!==undefined)return false
  }else if(roles!==undefined||!game.teams||!opposingTeams(game.teams,roster)||
    roster.filter(connectedRole).length<2||
    (replay&&JSON.stringify(initial)!==JSON.stringify(roster)))return false
  return roster.every((role,i)=>{
    if(connectedRole(role))return typeof seats[i]==='string'&&!!seats[i]
    return seats[i]===null&&(role==='computer'||role==='closed'||(waiting&&role==='open'))
  })
}

export function checkSave(data){
  if(data.version!==1||!Array.isArray(data.seats)||data.seats.length!==data.game?.players?.length)
    throw new IncompatibleSave('Unbekannte Spielstandversion')
  if(data.replay&&data.replay.rules!==rules)throw new IncompatibleSave('Unbekannte Simulationsversion')
  const {lobby,seats,game,replay}=data
  if(lobby!==undefined&&(data.solo||game.tick!==0||game.teams!==undefined||
      !validTeams(lobby,seats.length)||replay?.orders?.length))
    throw new IncompatibleSave('Ungültige Lobby')
  if(game.teams!==undefined||replay?.initial?.game?.teams!==undefined){
    if(data.solo||!validTeams(game.teams,seats.length)||new Set(game.teams).size<2||
       (replay&&JSON.stringify(game.teams)!==JSON.stringify(replay.initial?.game?.teams)))
      throw new IncompatibleSave('Ungültige Teamzuordnung')
  }
  if(!validRoster(data))throw new IncompatibleSave('Ungültige Platzvergabe')
  if((game.fishing!==undefined&&game.fishing!==1)||replay&&game.fishing!==replay.initial?.game?.fishing)
    throw new IncompatibleSave('Unbekannte Fischfangversion')
  if((game.movement!==undefined&&(!Number.isInteger(game.movement)||game.movement<1||game.movement>5))||
      replay&&game.movement!==replay.initial?.game?.movement)
    throw new IncompatibleSave('Unbekannte Bewegungsversion')
  if((game.hunting!==undefined&&game.hunting!==1)||replay&&game.hunting!==replay.initial?.game?.hunting)
    throw new IncompatibleSave('Unbekannte Jagdversion')
  if((game.harvest!==undefined&&game.harvest!==1)||replay&&game.harvest!==replay.initial?.game?.harvest)
    throw new IncompatibleSave('Unbekannte Simulationsversion')
  const settings=data.game.settings
  const initial=data.replay?.initial?.game?.settings
  for(const snapshot of [game,replay?.initial?.game]){
    if(!snapshot)continue
    try{
      const map=snapshot.mapGenerator
      if(snapshot.settings?.mapType==='plains'){
        const {generator}=plainsLayout(seats.length,snapshot.settings.seed)
        if(map?.version!==generator.version||map.state!==generator.state)throw Error()
      }else if(map!==undefined)throw Error()
    }catch{throw new IncompatibleSave('Karte passt nicht zum Spielstand')}
  }
  if(settings===undefined&&initial===undefined)return // Early river scenarios.
  try{
    if(!settings||data.replay&&!initial)throw Error()
    const current=settingsFor(settings)
    // Older drop-in saves included the creator's unused AI preference.
    if(!data.solo&&(current.speed??1)!==1)throw Error()
    if((current.lockTeams||current.lockObservers)&&(data.solo||!lobby&&!game.teams))throw Error()
    if(current.lockObservers&&(data.roles??game.roles)?.includes('observer'))throw Error()
    if(current.lockTeams&&(lobby??game.teams).some((team,i)=>team!==i))throw Error()
    if(data.replay&&JSON.stringify(current)!==JSON.stringify(settingsFor(initial)))throw Error()
  }catch{
    throw new IncompatibleSave('Regelprofil passt nicht zum Spielstand')
  }
}

function atomic(file,text){
  writeFileSync(file+'.tmp',text,{mode:0o600})
  renameSync(file+'.tmp',file)
}

export function saveMatch(file,data,rotate=false){
  const text=JSON.stringify(data)
  atomic(file,text)
  if(rotate){
    const slot=(Math.floor(data.game.tick/interval)-1)%slots+1
    atomic(file+'.auto-'+slot,text)
  }
}
