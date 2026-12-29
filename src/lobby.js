import {isPlayerRole} from '../web/population.js'
import {withRoles} from './sim.js'
import {updateVision} from './visibility.js'
import {recordFrom} from './replay.js'

export const validTeam=(team,count)=>Number.isInteger(team)&&team>=0&&team<count
export function validTeams(teams,count){
  return Array.isArray(teams)&&teams.length===count&&teams.every(team=>validTeam(team,count))
}

export const connectedRole=role=>role==='human'||role==='observer'
export function opposingTeams(teams,roles){
  return new Set(teams.filter((_,seat)=>isPlayerRole(roles[seat]))).size>=2
}

// Older waiting rooms only stored the occupied seat keys.
export const rolesFor=data=>data.roles??data.seats.map(key=>key?'human':'open')
const saveError='Speichern fehlgeschlagen'

// Readiness belongs to a connection. Changes to the roster invalidate all
// votes. Don't remove a participant until the new roster is durable.
export function configure(room,player,msg,save){
  const {data,ready,clients}=room
  const teams=data.lobby
  if(!teams)return 'lobby'
  const roles=rolesFor(data)
  function change(fields){
    const candidate={...data,...fields}
    if(!save(candidate))return saveError
    room.data=candidate
    ready.fill(false)
  }
  if(msg.type==='slot'){
    const {seat,role}=msg
    if(player!==0||ready[player]||!validTeam(seat,teams.length)||seat===0||
       !['open','closed','computer'].includes(role))return 'slot'
    if(connectedRole(roles[seat])&&msg.confirm!==true)return 'slot'
    if(roles[seat]===role)return
    const err=change({roles:roles.with(seat,role),seats:data.seats.with(seat,null)})
    if(err)return err
    const previous=clients.get(seat)
    clients.delete(seat)
    previous?.close(4002,'Seat released')
    return
  }
  if(msg.type==='observe'){
    if(data.game.settings?.lockObservers||ready[player]||typeof msg.observe!=='boolean')return 'observe'
    const role=msg.observe?'observer':'human'
    if(role!==roles[player])return change({roles:roles.with(player,role)})
    return
  }
  if(msg.type==='team'){
    const {seat=player,team}=msg
    if(data.game.settings?.lockTeams||ready[player]||!validTeam(team,teams.length)||!validTeam(seat,teams.length))return 'team'
    if(seat===player?roles[seat]!=='human':player!==0||roles[seat]!=='computer')return 'team'
    if(teams[seat]!==team)return change({lobby:teams.with(seat,team)})
    return
  }
  if(msg.type==='ready'){
    if(typeof msg.ready!=='boolean')return 'ready'
    if(msg.ready&&!roles.includes('open')&&!opposingTeams(teams,roles))return 'opponents'
    ready[player]=msg.ready
    return
  }
  if(msg.type!=='start'||player!==0)return 'start'
  if(roles.includes('open')||roles.filter(connectedRole).length<2)return 'participants'
  if(!opposingTeams(teams,roles))return 'opponents'
  if(roles.some((role,i)=>connectedRole(role)&&(!ready[i]||clients.get(i)?.readyState!==1)))return 'start'

  // Compute initial vision from the final roster only, excluding preview
  // buildings on seats which have become observers or closed slots.
  const game=withRoles({...data.game,teams},roles)
  const fog=updateVision(game)
  const next={...data,game,fog,replay:recordFrom(game,fog)}
  delete next.lobby
  delete next.roles
  if(!save(next)){
    ready.fill(false)
    return saveError
  }
  room.data=next
}

export function chat(room,player,{type,text,channel,recipients}){
  const {teams,players,winner}=room.data.game
  const waiting=!!room.data.lobby
  if(waiting!==(type==='lobby-chat')||winner!=null||room.data.solo)return 'chat'
  if(typeof text!=='string'||text.length>480||!text.trim()||
     [...text].length>240||/[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(text))return 'chat'
  const observer=seat=>!!players[seat].resigned||room.data.game.roles?.[seat]==='observer'
  const observing=observer(player)
  if(waiting||observing){
    if(channel!==undefined)return 'chat'
  }else{
    if(channel===undefined)channel=teams?'allies':'all'
    if(!['allies','enemies','all','custom'].includes(channel))return 'chat'
  }
  if(channel==='custom'){
    if(!Array.isArray(recipients)||!recipients.length||recipients.length>players.length||
       recipients.some(i=>!validTeam(i,players.length)))return 'chat'
  }else if(recipients!==undefined)return 'chat'

  // Derive sender and audience from the authenticated seat. Never include a
  // custom recipient list in messages forwarded to the other players.
  const packet=JSON.stringify({type,player,text:text.trim(),channel:channel==='allies'?undefined:channel})
  for(const [seat,peer] of room.clients){
    const ally=teams&&teams[seat]===teams[player]
    const recipient=waiting||seat===player||(observing?observer(seat):
      !observer(seat)&&(channel==='all'||(channel==='allies'&&ally)||
      (channel==='enemies'&&!ally)||(channel==='custom'&&recipients.includes(seat))))
    if(recipient&&peer.readyState===1&&peer.bufferedAmount<512*1024)
      peer.send(packet)
  }
}
