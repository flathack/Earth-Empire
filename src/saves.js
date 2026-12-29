import {renameSync,writeFileSync} from 'node:fs'
import {rules} from './replay.js'
import {settingsFor} from '../web/epochs.js'

export const interval=100,slots=3
export class IncompatibleSave extends Error {}

export function checkSave(data){
  if(data.version!==1||!Array.isArray(data.seats)||data.seats.length!==data.game?.players?.length)
    throw new IncompatibleSave('Unbekannte Spielstandversion')
  if(data.replay&&data.replay.rules!==rules)throw new IncompatibleSave('Unbekannte Simulationsversion')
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
