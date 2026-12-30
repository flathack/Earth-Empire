import {mutual,initialStances} from '../web/diplomacy.js'
import {worldSize} from '../web/terrain-rules.js'
import {canChoose,completeChoices,applyChoices} from './civilizations.js'
import {fourthWord,lowWord,highWord,thirdWord,validChoice} from '../web/civilizations.js'
import {kernel} from '../web/kernel.js'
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
// Internal Rust ABI only. Persisted role names and client messages stay unchanged.
const roleIds=['open','closed','computer','human','observer']
const pack=values=>values.reduce((word,value,i)=>word|((value&15)<<(4*i)),0)
const roster=roles=>pack(roles.map(role=>roleIds.indexOf(role)))
const mask=(values,include)=>values.reduce((word,value,i)=>include(value,i)?word|(1<<i):word,0)

export function controlsSeat(game,player){
  const role=game.roles?game.roles[player]:'human'
  return kernel.lobby_controls(roleIds.indexOf(role),!!game.players[player].resigned)
}

export function joinSeat(data,observe){
  return kernel.lobby_join(data.seats.length,roster(rolesFor(data)),observe,!!data.game.settings?.lockObservers)
}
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
    if(fields.roles&&data.choices)candidate.choices=data.choices.map((c,i)=>fields.roles[i]===roles[i]?c:null)
    if(!save(candidate))return saveError
    room.data=candidate
    ready.fill(false)
  }
  if(msg.type==='civilization'){
    const {seat=player,choice}=msg
    if(!data.choices||!canChoose(roles,player,seat,ready[player])||!validChoice(data.game.settings,choice))return 'civilization'
    const old=data.choices[seat]
    if(old&&old.preset===choice.preset&&lowWord(old.mask)===lowWord(choice.mask)&&highWord(old.mask)===highWord(choice.mask)&&thirdWord(old.mask)===thirdWord(choice.mask)&&fourthWord(old.mask)===fourthWord(choice.mask))return
    return change({choices:data.choices.with(seat,choice)})
  }
  if(msg.type==='slot'){
    const {seat,role}=msg
    if(!validTeam(seat,teams.length)||!['open','closed','computer'].includes(role)||
       !kernel.lobby_change(roles.length,roster(roles),player,seat,roleIds.indexOf(role),
         ready[player],msg.confirm===true,false))return 'slot'
    if(roles[seat]===role)return
    const err=change({roles:roles.with(seat,role),seats:data.seats.with(seat,null)})
    if(err)return err
    const previous=clients.get(seat)
    clients.delete(seat)
    previous?.close(4002,'Seat released')
    return
  }
  if(msg.type==='observe'){
    if(typeof msg.observe!=='boolean')return 'observe'
    const role=msg.observe?'observer':'human'
    if(!kernel.lobby_change(roles.length,roster(roles),player,player,roleIds.indexOf(role),
       ready[player],false,!!data.game.settings?.lockObservers))return 'observe'
    if(role!==roles[player])return change({roles:roles.with(player,role)})
    return
  }
  if(msg.type==='team'){
    const {seat=player,team}=msg
    if(!validTeam(team,teams.length)||!validTeam(seat,teams.length)||
      !kernel.lobby_team(roles.length,roster(roles),player,seat,team,ready[player],!!data.game.settings?.lockTeams))return 'team'
    if(teams[seat]!==team)return change({lobby:teams.with(seat,team)})
    return
  }
  if(msg.type==='ready'){
    if(typeof msg.ready!=='boolean')return 'ready'
    if(msg.ready&&data.choices&&roles.some((role,i)=>(role==='human'&&i===player||
       role==='computer'&&player===0)&&!data.choices[i]))return 'civilization'
    if(msg.ready&&!roles.includes('open')&&!opposingTeams(teams,roles))return 'opponents'
    ready[player]=msg.ready
    return
  }
  if(msg.type!=='start')return 'start'
  const refusal=kernel.lobby_start(roles.length,roster(roles),pack(teams),player,
    mask(ready,Boolean),mask(roles,(_,i)=>clients.get(i)?.readyState===1))
  if(refusal)return [null,'participants','opponents','start'][refusal]??'start'

  // Compute initial vision from the final roster only, excluding preview
  // buildings on seats which have become observers or closed slots.
  if(data.game.settings.civilizations&&!completeChoices(data.game.settings,roles,data.choices))return 'civilization'
  const game=withRoles({...data.game,teams},roles)
  game.diplomacy=1
  game.stances=initialStances(teams)
  if(data.choices)applyChoices(game,data.choices)
  const fog=updateVision(game)
  const next={...data,game,fog,replay:recordFrom(game,fog)}
  delete next.choices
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
  // The waiting room has one shared channel until the roster is final.
  const teamOf=i=>room.directory?room.directory.team(room.name,i):teams[i]
  const audience=waiting?0xff:kernel.match_audience(players.length,player,
    mask(players,(_,i)=>observer(i)),mask(players,(_,i)=>{
      const ally=room.data.game.diplomacy?mutual(room.data.game,player,i):teams&&teamOf(i)===teamOf(player)
      return channel==='all'||(channel==='allies'&&ally)||(channel==='enemies'&&!ally)||
        (channel==='custom'&&recipients.includes(i))
    }))
  for(const [seat,peer] of room.clients){
    const recipient=audience&(1<<seat)
    if(recipient&&peer.readyState===1&&peer.bufferedAmount<512*1024)
      peer.send(packet)
  }
}

// Outside the simulation and saved orders. Keep the cooldown on the room
// so reconnecting to a running match does not bypass it.
export function flare(room,player,msg,active){
  const game=room.data.game
  if(!game.teams||room.data.solo||room.data.lobby||game.winner!==null||
    msg.version!==1||!Number.isFinite(msg.x)||!Number.isFinite(msg.z)||
    Object.keys(msg).some(key=>!['type','version','x','z'].includes(key)))return 'flare'
  const live=mask(game.players,(_,i)=>active.includes(i)&&controlsSeat(game,i)&&room.clients.get(i)?.readyState===1)
  const teams=game.diplomacy?game.teams.map((_,i)=>mutual(game,player,i)?0:1):room.directory?game.teams.map((_,i)=>room.directory.team(room.name,i)):game.teams
  const audience=kernel.flare_audience(teams.length,player,pack(teams),live)
  const elapsed=game.tick-(room.lastFlare?.[player]??-20)
  if(!audience||!kernel.flare_allowed(msg.x,msg.z,worldSize(game.settings),elapsed))return 'flare'
  room.lastFlare??=[]
  room.lastFlare[player]=game.tick
  const packet=JSON.stringify({type:'flare',version:1,player,x:msg.x,z:msg.z})
  for(const [seat,peer] of room.clients){
    if((audience&(1<<seat))&&peer.bufferedAmount<512*1024)peer.send(packet)
  }
}
