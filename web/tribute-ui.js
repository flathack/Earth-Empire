import {friendly} from './diplomacy.js'
import {t} from './language.js'
import {resources,tributeQuote} from './tribute.js'

const $=id=>document.getElementById(id)
const member=seat=>t('Spieler')+' '+(seat+1)

export function tributeDialog(names,submit,notice,journal){
  const open=$('tribute-open'),dialog=$('tribute-dialog'),rows=$('tribute-rows')
  const clear=$('tribute-clear'),send=$('tribute-send')
  let seats=[],stock,drafts=[],state,owner,roles,mask
  const de=document.documentElement.lang==='de'
  const title=de?'Bündnisse und Tribute':'Alliances and tributes'
  open.title=title
  open.setAttribute('aria-label',title)
  const changed=()=>state.diplomacy&&mask!==state.stances[owner]
  const locked=()=>!state.diplomacy||state.settings.lockTeams
  const summary=resources.map(key=>{
    const label=document.createElement('th')
    label.scope='col'
    label.textContent=names[key]
    $('tribute-labels').append(label)
    return {key,available:$('tribute-stock').insertCell(),fee:$('tribute-fees').insertCell(),cost:$('tribute-totals').insertCell()}
  })
  function selected(){
    return drafts.filter(gift=>resources.some(key=>gift[key]))
  }
  function update(){
    const gifts=selected()
    const quote=gifts.length?tributeQuote(gifts,stock):null
    let affordable=!!quote
    for(const {key,available,fee,cost} of summary){
      const amount=quote?.total[key]??0
      available.textContent=stock[key]
      fee.textContent=quote?.fee[key]??0
      cost.textContent=amount
      cost.classList.toggle('short',amount>stock[key])
      if(amount>stock[key])affordable=false
    }
    clear.disabled=!gifts.length&&!changed()
    send.disabled=gifts.length?!affordable:!changed()
    send.textContent=changed()?(de?'Bestätigen':'Confirm'):t('Tribut senden')
    $('tribute-error').hidden=!gifts.length||affordable
  }
  function describe(side,to){
    const allied=friendly(state,to,owner)
    const prefix=state.diplomacy?(de?'Zu dir · ':'To you · '):''
    const role=roles?.[to]==='computer'?t('Computer')+' · ':''
    side.textContent=prefix+role+t(allied?'Verbündet':'Feindlich')
    side.className=allied?'ally':'enemy'
  }
  function prepare(){
    mask=state.stances?.[owner]
    rows.replaceChildren()
    $('tribute-title').textContent=title
    $('diplomacy-help').textContent=member(owner)+' · '+(locked()?
      (de?'Feste Beziehungen':'Fixed relations'):
      (de?'Haken setzen, um eigene Angriffe zu stoppen. Die Gegenseite entscheidet unabhängig.':
          'Check to stop your own attacks. The other player decides independently.'))
    drafts=seats.map(to=>({to}))
    for(const gift of drafts){
      const row=rows.insertRow(),label=document.createElement('th')
      label.scope='row'
      const recipient=member(gift.to)
      const side=document.createElement('small')
      describe(side,gift.to)
      label.append(recipient,side)
      if(state.diplomacy){
        const stance=document.createElement('label'),box=document.createElement('input')
        box.type='checkbox'
        box.dataset.ally=gift.to
        box.checked=friendly(state,owner,gift.to)
        box.disabled=!!locked()
        const text=de?'Verbünden':'Ally'
        box.setAttribute('aria-label',text+' · '+recipient)
        box.onchange=()=>{
          if(box.checked)mask|=1<<gift.to
          else mask&=~(1<<gift.to)
          update()
        }
        stance.append(box,text)
        label.append(stance)
      }
      row.append(label)
      for(const key of resources){
        const button=document.createElement('button')
        button.dataset.to=gift.to
        button.dataset.resource=key
        function adjust(delta){
          const value=Math.max(0,(gift[key]??0)+delta)
          if(value)gift[key]=value
          else delete gift[key]
          button.textContent=value
          button.setAttribute('aria-label',recipient+' · '+names[key]+' '+value)
          button.classList.toggle('chosen',value>0)
          if(delta)update()
        }
        adjust(0)
        button.onclick=()=>adjust(100)
        button.oncontextmenu=e=>{e.preventDefault();adjust(-100)}
        button.onkeydown=e=>{
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault()
            adjust(e.key==='ArrowDown'?-100:100)
          }
        }
        row.insertCell().append(button)
      }
    }
    update()
  }
  open.onclick=()=>{prepare();dialog.showModal()}
  clear.onclick=prepare
  $('tribute-cancel').onclick=()=>dialog.close()
  send.onclick=()=>{
    if(send.disabled)return
    submit(selected(),changed()?mask:undefined)
    dialog.close()
  }
  function disconnect(){
    open.hidden=true
    if(dialog.open)dialog.close()
  }
  function sync({game,lobby},player){
    const eligible=game.eligibleRecipients??[]
    const own=game.players[player]
    if(lobby||game.winner!=null||game.roles?.[player]==='observer'||!own||own.resigned||!eligible.length)
      return disconnect()
    open.hidden=false
    const reset=seats.join(',')!==eligible.join(',')||state?.stances?.[owner]!==game.stances?.[player]
    const incoming=game.diplomacy&&seats.some(i=>friendly(state,i,owner)!==friendly(game,i,player))
    seats=eligible
    state=game
    roles=game.roles
    owner=player
    const refresh=stock!==undefined&&(stock.tech?.length!==own.tech?.length||resources.some(key=>stock[key]!==own[key]))
    stock=own
    if(!dialog.open)return
    // A resignation can invalidate a draft while the dialog is open.
    if(reset)return prepare()
    if(incoming)drafts.forEach((gift,i)=>describe(rows.rows[i].querySelector('small'),gift.to))
    if(refresh)update()
  }
  function receive({from,recipients}){
    const message=member(from)+' '+t('sendet Tribut an')+' '+recipients.map(member).join(', ')+'.'
    const log=$('messages'),line=document.createElement('p')
    line.className='tribute-event'
    line.textContent=message
    journal.append(line)
    log.append(line)
    if(log.childElementCount>80)log.firstElementChild.remove()
    log.scrollTop=log.scrollHeight
    notice(message)
  }
  function announce({from,previous,mask}){
    for(let i=0;i<8;i++){
      if(!((previous^mask)&(1<<i)))continue
      const text=member(from)+(de?' betrachtet ':' regards ')+member(i)+(de?' als ':' as ')+
        (mask&(1<<i)?(de?'Verbündeten':'an ally'):(de?'Feind':'an enemy'))+'.'
      journal.append(text)
      notice(text)
    }
  }
  return {sync,disconnect,receive,announce}
}
