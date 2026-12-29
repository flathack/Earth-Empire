import {updateVision} from './visibility.js'
import {recordFrom} from './replay.js'

export const validTeam=(team,count)=>Number.isInteger(team)&&team>=0&&team<count
export function validTeams(teams,count){
  return Array.isArray(teams)&&teams.length===count&&teams.every(team=>validTeam(team,count))
}

// Only team assignments persist during setup. Readiness belongs to a
// connection, so a restart or takeover must not cast a vote for a player.
export function configure(room,player,msg,save){
  const {data,ready,clients}=room
  const teams=data.lobby
  if(!teams)return 'lobby'
  if(msg.type==='team'){
    if(ready[player]||!validTeam(msg.team,teams.length))return 'team'
    if(teams[player]===msg.team)return
    const next=teams.slice()
    next[player]=msg.team
    const candidate={...data,lobby:next}
    if(!save(candidate))return 'Speichern fehlgeschlagen'
    room.data=candidate
    ready.fill(false)
    return
  }
  if(msg.type==='ready'){
    if(typeof msg.ready!=='boolean')return 'ready'
    if(msg.ready&&new Set(teams).size<2)return 'opponents'
    ready[player]=msg.ready
    return
  }
  if(msg.type!=='start'||player!==0||!ready.every(Boolean)||clients.size!==teams.length||
     [...clients.values()].some(peer=>peer.readyState!==1))return 'start'
  // Commit the teams and the matching tick-zero replay together. Publish
  // the first frame only after the new match has reached durable storage.
  const game={...data.game,teams}
  const fog=updateVision(game,data.fog)
  const next={...data,game,fog,replay:recordFrom(game,fog)}
  delete next.lobby
  if(!save(next)){
    ready.fill(false)
    return 'Speichern fehlgeschlagen'
  }
  room.data=next
}

export function chat(room,player,{type,text,channel,recipients}){
  const {teams,players,winner}=room.data.game
  const waiting=!!room.data.lobby
  if(waiting!==(type==='lobby-chat')||winner!=null||room.data.solo)return 'chat'
  if(typeof text!=='string'||text.length>480||!text.trim()||
     [...text].length>240||/[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(text))return 'chat'
  const observing=!!players[player].resigned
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
    const recipient=waiting||seat===player||(observing?players[seat].resigned:
      !players[seat].resigned&&(channel==='all'||(channel==='allies'&&ally)||
      (channel==='enemies'&&!ally)||(channel==='custom'&&recipients.includes(seat))))
    if(recipient&&peer.readyState===1&&peer.bufferedAmount<512*1024)
      peer.send(packet)
  }
}
