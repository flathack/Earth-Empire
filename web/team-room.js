import {t} from './language.js'
import {epochs} from './epochs.js'
import {colors} from './models.js'

const $=id=>document.getElementById(id)
const member=i=>t('Spieler')+' '+(i+1)
const team=i=>'Team '+(i+1)

export function outcome(game,player){
  const {teams,winner}=game
  if(!teams)return t(winner===player?'Sieg':'Niederlage')
  const won=teams[player]===teams[winner]&&!game.players[player].resigned
  return t(won?'Sieg':'Niederlage')+' · '+team(teams[winner])
}

export function teamRoom(room,emit,resign,solo){
  const waiting=$('waiting'),ready=$('ready'),select=$('team'),invite=$('invite')
  const start=$('start-match'),switchRoom=$('switch-room')
  const toggle=$('chat-toggle'),chat=$('team-chat'),input=$('chat-input')
  const log=$('messages'),confirm=$('confirm-resign')
  const channel=$('chat-channel'),recipients=$('chat-recipients'),feed=$('chat-feed')
  let signature='',unread=0,observing=false,roster=''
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
    $('waiting-error').textContent=t(text)
    $('waiting-error').hidden=!text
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
    const {teams,ready:flags}=lobby
    const lang=document.documentElement.lang
    const {profile,startEpoch,endEpoch}=game.settings
    $('waiting-settings').textContent=t('Flusswacht')+' · '+profile+' · '+epochs[startEpoch][lang]+' – '+epochs[endEpoch][lang]+
      ' · '+online.length+'/'+teams.length+' online'
    if(!waiting.open){
      // Build the invitation from public room data only.
      const url=new URL(location.pathname,location.origin)
      url.search=new URLSearchParams({room,count:teams.length,lobby:1})
      invite.value=url.href
      for(const i of teams.keys())select.add(new Option(team(i),i))
      waiting.showModal()
    }
    $('seats').replaceChildren(...teams.map((id,i)=>{
      const row=document.createElement('div')
      if(i===player)row.classList.add('self')
      const status=!online.includes(i)?'offline':flags[i]?t('Bereit'):t('Wartet')
      for(const value of [member(i)+(i===player?' · '+t('Du'):''),team(id),status]){
        const cell=document.createElement('span')
        cell.textContent=value
        row.append(cell)
      }
      if(flags[i])row.classList.add('ready')
      return row
    }))
    select.value=String(teams[player])
    ready.setAttribute('aria-pressed',String(flags[player]))
    ready.textContent=t(flags[player]?'Nicht bereit':'Bereit')
    ready.disabled=false
    select.disabled=switchRoom.disabled=flags[player]
    start.hidden=player!==0
    start.disabled=player!==0||!teams.every((_,i)=>online.includes(i)&&flags[i])
    $('waiting-hint').textContent=t(new Set(teams).size<2?
      'Mindestens zwei gegnerische Teams bilden.':player===0?
      'Sobald alle bereit sind, kannst du die Partie starten.':'Spieler 1 startet die Partie, wenn alle bereit sind.')
  }

  // Private selections survive changing the channel and reopening the chat.
  function setRecipients(game,player){
    channel.value=game.teams?'allies':'all'
    for(const seat of game.players.keys()){
      if(seat===player)continue
      const label=document.createElement('label')
      const box=document.createElement('input')
      box.type='checkbox'
      box.value=String(seat)
      box.checked=!!game.teams&&game.teams[seat]===game.teams[player]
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
      const line=row.cloneNode(true)
      feed.append(line)
      if(feed.childElementCount>4)feed.firstElementChild.remove()
      setTimeout(()=>line.remove(),8000)
      if(chat.hidden)toggle.textContent=chatLabel()+' ('+(++unread)+')'
    }
  }
  function sync(packet,player){
    const {game,lobby}=packet
    const resigned=game.players[player].resigned
    $('resign').hidden=!!lobby||game.winner!=null||!!resigned
    if($('resign').hidden&&confirm.open)confirm.close()
    if(lobby)return showWaiting(packet,player)
    if(waiting.open)waiting.close()
    if(resigned&&!observing){
      // A team draft must never be posted into the observer channel.
      observing=true
      unread=0
      input.value=''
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
      if(!observing)updateRoster(packet.online)
      input.disabled=game.winner!=null
      $('chat-form').querySelector('button').disabled=input.disabled
    }
  }
  function disconnected(reason){
    signature=''
    ready.disabled=select.disabled=start.disabled=true
    switchRoom.disabled=false
    if(waiting.open)error(reason)
  }
  return {sync,receive,disconnected,error}
}
