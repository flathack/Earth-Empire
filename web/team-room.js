import {mutual,initialStances} from './diplomacy.js'
import {civilizationEditor} from './civilization-editor.js'
import {difficultyLabel,t} from './language.js'
import {epochs,mapShapeOf} from './epochs.js'
import {landscapes,mapShapes,mapSizes} from './map-labels.js'
import {colors} from './models.js'

const $=id=>document.getElementById(id)
function mapLabel(settings){
  const lang=document.documentElement.lang
  const seed=t('Startwert')+' '+settings.seed
  if(settings.mapType==='generated')
    return [mapShapes[lang][mapShapeOf(settings)],landscapes[lang][settings.terrainKind],mapSizes[lang][settings.mapSize],seed].join(' · ')
  return settings.mapType==='plains'?t('Ebene')+' · '+seed:t('Flusswacht')
}
const member=i=>t('Spieler')+' '+(i+1)
const team=i=>'Team '+(i+1)
const roleLabel=role=>t({human:'Spieler',observer:'Beobachter',computer:'Computer',closed:'Geschlossen',open:'Offen'}[role])
const participant=role=>role==='human'||role==='observer'
const active=role=>role==='human'||role==='computer'
export function onlineCount({game,lobby,online}){
  const roles=lobby?.roles??game.roles
  const capacity=roles?roles.filter(r=>participant(r)||r==='open').length:game.players.length
  const count=roles?online.filter(i=>participant(roles[i])).length:online.length
  return count+'/'+capacity+' online'
}

export function outcome(game,player){
  const {teams,winner}=game
  if(winner===-1)return t('Unentschieden')
  if(game.wonderVictory){
    const who=game.players.flatMap((_,i)=>game.victors&(1<<i)?[member(i)]:[])
    return (document.documentElement.lang==='de'?'Wundersieg':'Wonder victory')+' · '+who.join(', ')
  }
  if(game.diplomacy&&initialStances(teams).some((mask,i)=>game.stances[i]!==mask)){
    const winners=teams.flatMap((_,i)=>game.victors&(1<<i)?[member(i)]:[])
    const result=game.roles?.[player]==='observer'?'Gewinner':game.victors&(1<<player)?'Sieg':'Niederlage'
    return t(result)+' · '+winners.join(', ')
  }
  if(game.roles?.[player]==='observer')return t('Gewinner')+' · '+team(teams[winner])
  if(!teams)return t(winner===player?'Sieg':'Niederlage')
  const won=teams[player]===teams[winner]&&!game.players[player].resigned
  return t(won?'Sieg':'Niederlage')+' · '+team(teams[winner])
}

export function teamRoom(room,emit,resign,solo,journal,previewCitizens){
  const editor=civilizationEditor(emit,previewCitizens)
  const waiting=$('waiting'),ready=$('ready'),select=$('team'),invite=$('invite')
  const observe=$('observe'),confirmSlot=$('confirm-slot')
  const start=$('start-match'),switchRoom=$('switch-room')
  const toggle=$('chat-toggle'),chat=$('team-chat'),input=$('chat-input')
  const log=$('messages'),confirm=$('confirm-resign')
  const channel=$('chat-channel'),recipients=$('chat-recipients'),feed=$('chat-feed')
  let signature='',unread=0,observing=false,roster=''
  let previousAllies
  const chatLabel=()=>t(observing?'Beobachterchat':'Chat')
  $('waiting-title').textContent=room
  waiting.oncancel=e=>e.preventDefault()
  switchRoom.onclick=()=>$('lobby').showModal()
  $('resign').onclick=()=>confirm.showModal()
  $('resign-no').onclick=()=>confirm.close()
  $('resign-yes').onclick=()=>{
    confirm.close()
    $('lobby').close()
    resign()
  }

  function error(text){
    if(text&&waiting.open)signature=''
    $('waiting-error').textContent=t(text)
    $('waiting-error').hidden=!text
  }
  observe.onchange=()=>{
    error('')
    emit({type:'observe',observe:observe.checked})
  }
  $('slot-no').onclick=()=>confirmSlot.close()
  function roleSelect(seat,current,locked){
    const picker=document.createElement('select')
    picker.dataset.slot=String(seat)
    picker.setAttribute('aria-label',t('Rolle')+' · '+t('Platz')+' '+(seat+1))
    if(participant(current)){
      const option=new Option(roleLabel(current),current)
      option.disabled=true
      picker.add(option)
    }
    for(const role of ['open','closed','computer'])picker.add(new Option(roleLabel(role),role))
    picker.value=current
    picker.disabled=locked
    picker.onchange=()=>{
      error('')
      const role=picker.value
      picker.value=current
      if(!participant(current))return emit({type:'slot',seat,role})
      $('slot-target').textContent=t('Platz')+' '+(seat+1)+' · '+roleLabel(current)+' → '+roleLabel(role)
      $('slot-yes').onclick=()=>{
        confirmSlot.close()
        emit({type:'slot',seat,role,confirm:true})
      }
      confirmSlot.showModal()
    }
    return picker
  }
  function aiTeam(seat,teams,locked){
    const picker=document.createElement('select')
    picker.dataset.team=String(seat)
    picker.setAttribute('aria-label','Team · '+t('Platz')+' '+(seat+1))
    for(const i of teams.keys())picker.add(new Option(team(i),i))
    picker.value=String(teams[seat])
    picker.disabled=locked
    picker.onchange=()=>{
      error('')
      emit({type:'team',seat,team:Number(picker.value)})
    }
    return picker
  }
  select.onchange=()=>{
    error('')
    emit({type:'team',team:Number(select.value)})
  }
  ready.onclick=()=>{
    error('')
    emit({type:'ready',ready:ready.getAttribute('aria-pressed')!=='true'})
  }
  start.onclick=()=>{
    error('')
    emit({type:'start'})
  }
  invite.onclick=()=>invite.select()
  $('copy-invite').onclick=async()=>{
    const button=$('copy-invite')
    try{
      await navigator.clipboard.writeText(invite.value)
      button.textContent=t('Kopiert')
    }catch{
      invite.select()
      button.textContent=t('Link markieren und kopieren')
    }
    setTimeout(()=>button.textContent=t('Kopieren'),2500)
  }
  function showWaiting({lobby,online,game},player){
    const key=JSON.stringify([lobby,online,player])
    if(key===signature)return
    signature=key
    if(confirmSlot.open)confirmSlot.close()
    const {teams,ready:flags,roles=teams.map(()=>'human')}=lobby
    const lang=document.documentElement.lang
    const {profile,startEpoch,endEpoch}=game.settings
    $('waiting-settings').textContent=mapLabel(game.settings)+' · '+profile+' · '+epochs[startEpoch][lang]+' – '+epochs[endEpoch][lang]+
      (game.settings.wonderTarget?' · '+game.settings.wonderTarget+(lang==='de'?' Wunder':' wonders')+' / '+game.settings.wonderSeconds+' s':'')+
      (game.settings.revealMap?' · '+t('Gelände aufgedeckt'):'')+
      ' · '+difficultyLabel(game.settings)+' · '+onlineCount({game,lobby,online})
    if(!waiting.open){
      // Build the invitation from public room data only.
      const url=new URL(location.pathname,location.origin)
      const inviteParams={room,count:teams.length,lobby:1}
      if(game.settings.mapShape){
        inviteParams.mapShape=game.settings.mapShape
        inviteParams.mapShapeVersion=game.mapShapeVersion
      }
      url.search=new URLSearchParams(inviteParams)
      invite.value=url.href
      for(const i of teams.keys())select.add(new Option(team(i),i))
      waiting.showModal()
    }
    const host=player===0,locked=flags[player]
    const missing=editor.sync({...lobby,roles},player,game.settings)
    $('seats').replaceChildren(...roles.map((role,i)=>{
      const row=document.createElement('div')
      if(i===player)row.classList.add('self')
      const status=!participant(role)?'':!online.includes(i)?'offline':flags[i]?t('Bereit'):t('Wartet')
      const label=t('Platz')+' '+(i+1)+(i===player?' · '+t('Du'):'')
      const roleCell=host&&i!==player?roleSelect(i,role,locked):roleLabel(role)
      const teamCell=host&&role==='computer'?aiTeam(i,teams,locked||!!game.settings.lockTeams):active(role)?team(teams[i]):'—'
      for(const value of [label,roleCell,teamCell,status]){
        if(value instanceof HTMLElement)row.append(value)
        else{
          const cell=document.createElement('span')
          cell.textContent=value
          row.append(cell)
        }
      }
      if(flags[i]&&participant(role))row.classList.add('ready')
      return row
    }))
    observe.checked=roles[player]==='observer'
    switchRoom.disabled=locked
    observe.disabled=locked||!!game.settings.lockObservers
    select.value=String(teams[player])
    select.disabled=locked||observe.checked||!!game.settings.lockTeams
    ready.setAttribute('aria-pressed',String(locked))
    ready.textContent=t(locked?'Nicht bereit':'Bereit')
    ready.disabled=missing&&!locked
    const opponents=new Set(teams.filter((_,seat)=>active(roles[seat])))
    const reason=roles.includes('open')?'Alle offenen Plätze belegen oder schließen.':
      roles.filter(participant).length<2?'Mindestens zwei Personen müssen teilnehmen.':
      opponents.size<2?'Mindestens zwei gegnerische Teams bilden.':''
    start.hidden=!host
    start.disabled=!host||!!reason||roles.some((role,i)=>participant(role)&&(!online.includes(i)||!flags[i]))
    $('waiting-hint').textContent=missing?(lang==='de'?'Zuerst Zivilisation wählen.':'Choose a civilization first.'):t(reason||(host?'Sobald alle bereit sind, kannst du die Partie starten.':
      'Spieler 1 startet die Partie, wenn alle bereit sind.'))
  }

  // Private selections survive changing the channel and reopening the chat.
  function setRecipients(game,player){
    channel.value=game.teams?'allies':'all'
    for(const seat of game.players.keys()){
      if(seat===player||game.roles&&game.roles[seat]!=='human')continue
      const label=document.createElement('label')
      const box=document.createElement('input')
      box.type='checkbox'
      box.value=String(seat)
      box.checked=mutual(game,player,seat)
      label.append(box,member(seat),document.createElement('small'))
      recipients.append(label)
    }
  }
  function updateRoster(online){
    const key=online.join(',')
    if(roster===key)return
    roster=key
    for(const box of recipients.querySelectorAll('input')){
      box.nextElementSibling.textContent=online.includes(Number(box.value))?'online':'offline'
    }
  }
  channel.onchange=()=>{
    recipients.hidden=channel.value!=='custom'
    input.setCustomValidity('')
  }
  recipients.onchange=()=>input.setCustomValidity('')

  function openChat(open){
    if(!open&&chat.contains(document.activeElement))document.activeElement.blur()
    chat.hidden=!open
    toggle.setAttribute('aria-expanded',String(open))
    input.setCustomValidity('')
    if(open){
      unread=0
      toggle.textContent=chatLabel()
      input.focus()
      log.scrollTop=log.scrollHeight
    }else input.value=''
  }
  toggle.onclick=()=>openChat(chat.hidden)
  $('chat-close').onclick=()=>openChat(false)
  document.addEventListener('keydown',e=>{
    if(toggle.hidden||document.querySelector('dialog[open]'))return
    if(e.key==='Escape'&&!chat.hidden){
      e.stopPropagation()
      openChat(false)
    }
    if(e.key==='Enter'&&chat.hidden&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&
       !e.target.matches('button,input,select,textarea')){
      e.preventDefault()
      openChat(true)
    }
  })
  document.addEventListener('pointerdown',e=>{
    if(!chat.hidden&&e.target!==toggle&&!chat.contains(e.target))openChat(false)
  })
  chat.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Escape'){
      e.preventDefault()
      openChat(false)
    }
  }
  function compose(form,field,type){
    form.onsubmit=e=>{
      e.preventDefault()
      const text=field.value.trim()
      if(!text)return
      const packet={type,text}
      if(type==='chat'&&!observing){
        packet.channel=channel.value
        if(packet.channel==='custom'){
          packet.recipients=Array.from(recipients.querySelectorAll('input:checked'),box=>Number(box.value))
          if(!packet.recipients.length){
            input.setCustomValidity(t('Bitte Empfänger auswählen.'))
            input.reportValidity()
            return
          }
        }
      }
      if(emit(packet))field.value=''
      field.focus()
    }
  }
  compose($('chat-form'),input,'chat')
  compose($('waiting-form'),$('waiting-input'),'lobby-chat')
  function receive({type,player,text,channel:to='allies'}){
    const messages=type==='lobby-chat'?$('waiting-messages'):log
    const row=document.createElement('p'),sender=document.createElement('b')
    sender.textContent=member(player)
    sender.style.color='#'+colors[player].toString(16).padStart(6,'0')
    row.append(sender)
    // The manual marks allies, enemies and custom recipients in parentheses.
    // Public, room and observer messages need no extra audience marker.
    if(type==='chat'&&!observing&&to!=='all'){
      const marker=document.createElement('small')
      marker.textContent='('+t({allies:'Verbündete',enemies:'Gegner',custom:'Auswahl'}[to])+')'
      row.append(marker)
    }
    row.append(' ',text)
    messages.append(row)
    if(messages.childElementCount>80)messages.firstElementChild.remove()
    messages.scrollTop=messages.scrollHeight
    if(type==='chat'){
      journal.append(row)
      const line=row.cloneNode(true)
      feed.append(line)
      if(feed.childElementCount>4)feed.firstElementChild.remove()
      setTimeout(()=>line.remove(),8000)
      if(chat.hidden)toggle.textContent=chatLabel()+' ('+(++unread)+')'
    }
  }
  function sync(packet,player){
    const {game,lobby}=packet
    const map=mapLabel(game.settings)
    if($('lobby-title').textContent!==map){
      $('lobby-title').textContent=map
      document.title='Dawn to Orbit · '+map
    }
    const resigned=game.players[player].resigned||game.roles?.[player]==='observer'
    $('resign').hidden=!!lobby||game.winner!=null||!!resigned
    if($('resign').hidden&&confirm.open)confirm.close()
    if(lobby)return showWaiting(packet,player)
    if(confirmSlot.open)confirmSlot.close()
    if(waiting.open){editor.close();waiting.close()}
    if(resigned&&!observing){
      // A team draft must never be posted into the observer channel.
      observing=true
      unread=0
      input.value=''
      journal.clear()
      log.replaceChildren()
      feed.replaceChildren()
      input.setCustomValidity('')
      $('chat-destination').hidden=recipients.hidden=true
      $('chat-team').textContent=chatLabel()
      toggle.textContent=chatLabel()
      $('chat-audience').textContent=t('Nur an Beobachter')
    }
    if(!solo){
      if(toggle.hidden){
        toggle.hidden=false
        if(!observing){
          $('chat-team').textContent=game.teams?team(game.teams[player]):chatLabel()
          setRecipients(game,player)
        }
      }
      if(!observing&&game.diplomacy){
        const allies=game.stances.map((_,i)=>mutual(game,player,i))
        if(previousAllies)for(const box of recipients.querySelectorAll('input')){
          if(previousAllies[box.value]&&!allies[box.value])box.checked=false
        }
        previousAllies=allies
        $('chat-team').textContent=t('Chat')
      }
      if(!observing)updateRoster(packet.online)
      input.disabled=game.winner!=null
      $('chat-form').querySelector('button').disabled=input.disabled
    }
  }
  function disconnected(reason){
    signature=''
    if(confirmSlot.open)confirmSlot.close()
    for(const picker of $('seats').querySelectorAll('select'))picker.disabled=true
    ready.disabled=observe.disabled=select.disabled=start.disabled=true
    switchRoom.disabled=false
    if(waiting.open)error(reason)
  }
  return {sync,receive,disconnected,error,soloChoices:editor.soloChoices}
}
