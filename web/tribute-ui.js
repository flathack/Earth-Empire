import {t} from './language.js'
import {resources,tributeQuote} from './tribute.js'

const $=id=>document.getElementById(id)
const member=seat=>t('Spieler')+' '+(seat+1)

export function tributeDialog(names,submit,notice,journal){
  const open=$('tribute-open'),dialog=$('tribute-dialog'),rows=$('tribute-rows')
  const clear=$('tribute-clear'),send=$('tribute-send')
  let seats=[],stock,drafts=[],teams,owner,roles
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
    clear.disabled=!gifts.length
    send.disabled=!affordable
    $('tribute-error').hidden=!gifts.length||affordable
  }
  function prepare(){
    rows.replaceChildren()
    drafts=seats.map(to=>({to}))
    for(const gift of drafts){
      const row=rows.insertRow(),label=document.createElement('th')
      label.scope='row'
      const recipient=member(gift.to)
      const side=document.createElement('small')
      const allied=teams&&teams[gift.to]===teams[owner]
      side.textContent=(roles?.[gift.to]==='computer'?t('Computer')+' · ':'')+t(allied?'Verbündet':'Feindlich')
      side.className=allied?'ally':'enemy'
      label.append(recipient,side)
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
    submit(selected())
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
    const changed=seats.join(',')!==eligible.join(',')
    seats=eligible
    teams=game.teams
    roles=game.roles
    owner=player
    const refresh=stock!==undefined&&(stock.tech?.length!==own.tech?.length||resources.some(key=>stock[key]!==own[key]))
    stock=own
    if(!dialog.open)return
    // A resignation can invalidate a draft while the dialog is open.
    if(changed)prepare()
    else if(refresh)update()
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
  return {sync,disconnect,receive}
}
