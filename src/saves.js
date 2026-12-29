import {validTeams} from './lobby.js'
import {renameSync,writeFileSync} from 'node:fs'
import {rules} from './replay.js'
import {settingsFor} from '../web/epochs.js'

export const interval=100,slots=3
export class IncompatibleSave extends Error {}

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
  const settings=data.game.settings
  const initial=data.replay?.initial?.game?.settings
  if(settings===undefined&&initial===undefined)return // Early river scenarios.
  try{
    if(!settings||data.replay&&!initial)throw Error()
    const current=settingsFor(settings)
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
