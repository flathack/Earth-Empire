import {remainingSeconds} from './hud-time.js'
import {productionOrder} from './production.js'
import {ageOrder} from './epochs.js'
import {kernel} from './kernel.js'
import {resources} from './tribute.js'
import {researchArt} from './research-art.js'
import {commandArt} from './action-art.js'
import {metalPrice} from './metallurgy.js'

export const metallurgyHint=lang=>lang==='de'
  ?'Metallurgie · In allen Epochen ersetzt Eisen fehlendes Gold beim Bezahlen im Verhältnis 1:1 und umgekehrt.'
  :'Metallurgy · In every age, iron covers missing gold at a 1:1 rate and vice versa.'

export function productionBlock(player,price,length,queued,places=0,free=0){
  const order=productionOrder(length,queued,places,free)
  return order.reason?order:resourceBlock(player,metalPrice(player,price))
}

export function buildBlock(player,price){
  return resourceBlock(player,metalPrice(player,price))
}

export function ageBlock(player,next,length,queued,built){
  const order=ageOrder(length,queued,built,next)
  return order.reason?order:resourceBlock(player,metalPrice(player,next.price))
}

function resourceBlock(player,price){
  const mask=kernel.missing_resources(...resources.map(key=>player[key]),...resources.map(key=>price[key]??0))
  if(mask)return {reason:'resources',missing:resources.filter((key,i)=>mask&(1<<i))}
  return null
}

// Keep keyboard focus while a worker delivers resources or a tribute arrives.
export function productionButtons(reasonLabel,names,lang='en'){
  const buttons=[]
  function refresh(player,length,entry){
    const {button,tech,queued,hint,places,free,build}=entry
    const price=metalPrice(player,tech.price)
    const order=build?null:entry.built===undefined?productionOrder(length,queued,places??0,free??0):
      ageOrder(length,queued,entry.built,tech)
    const block=entry.restriction?{reason:entry.restriction}:order?.reason?order:resourceBlock(player,price)
    const costs=block?.missing?.map(key=>Math.ceil(price[key]-player[key])+' '+names[key])
    const reason=block?[reasonLabel(block.reason),costs?.join(' + ')].filter(Boolean).join(' · '):''
    const swapped=!block&&((price.gold??0)!==(tech.price.gold??0)||(price.iron??0)!==(tech.price.iron??0))
    const payment=swapped?resources.filter(key=>price[key]>0).map(key=>price[key].toLocaleString(lang)+' '+names[key]).join(' + '):''
    const prefix=payment?(lang==='de'?'Metallurgie · Zahlung ':'Metallurgy · Payment ')+payment:reason
    const title=[prefix,hint].filter(Boolean).join(' · ')
    const blocked=block?.reason??''
    if(title!==button.title||button.disabled!==!!block||((places!==undefined||build)&&button.dataset.blocked!==blocked)){
      if(payment)button.dataset.metallurgy=payment
      else delete button.dataset.metallurgy
      button.title=title
      button.firstElementChild.dataset.reason=reason
      button.disabled=!!block
      if(places!==undefined||build)button.dataset.blocked=blocked
      button.setAttribute('aria-description',title)
    }
  }
  return {
    clear(){buttons.length=0},
    build(button,price,player,hint=''){
      const entry={button,tech:{price},hint,build:true}
      buttons.push(entry)
      refresh(player,0,entry)
    },
    order(button,price,queued,hint,player,length,places,free,restriction){
      // Selection, reservations and queued upgrades change the deck signature.
      // Stock changes alone refresh the same buttons without stealing focus.
      const entry={button,tech:{price},queued,hint,places,free,restriction}
      buttons.push(entry)
      refresh(player,length,entry)
    },
    advance(button,tech,queued,hint,player,length,built){
      const entry={button,tech,queued,hint,built}
      buttons.push(entry)
      refresh(player,length,entry)
    },
    add(button,tech,queued,hint,player,length){
      button.dataset.tech=tech.id
      button.style.setProperty('--art',researchArt(tech.id))
      const entry={button,tech,queued,hint}
      buttons.push(entry)
      refresh(player,length,entry)
    },
    update(player,length){for(const entry of buttons)refresh(player,length,entry)}
  }
}

// A paid launch stays on the last tick until the berth is clear.
// Do not identify a blocker that the player may not be able to see.
export function launchHint(job,lang){
  if(job?.left!==1||!['boat','transport','warRaft','hunter'].includes(job.kind))return ''
  return lang==='de'?'Ausfahrt freihalten':'Keep the berth clear'
}

export function productionQueue(panel,lang){
  const name=lang==='de'?'Warteschlange':'Production queue'
  panel.setAttribute('aria-label',name)
  let previous=''
  const rows=[]
  return (queue,label,remove,rate=1)=>{
    const key=queue?.length?Boolean(remove)+':'+queue.map(j=>j.kind+'/'+(j.unit??'')).join(','):''
    if(key!==previous){
      previous=key
      panel.hidden=!key
      panel.replaceChildren()
      rows.length=0
      delete panel.dataset.eta
      panel.setAttribute('aria-label',name)
    }
    if(!key)return
    const launch=launchHint(queue[0],lang)
    let ticks=0
    queue.forEach((job,index)=>{
      ticks+=job.left
      if(!rows[index]){
        const item=document.createElement('li')
        const kind=job.kind==='refit'?'boat':job.kind==='ferryRefit'?'transport':job.kind
        const art=researchArt(kind)??commandArt(kind,job.unit??kind)
        if(art)item.style.setProperty('--art',art)
        item.dataset.job=job.kind
        if(remove){
          const button=document.createElement('button')
          button.type='button'
          button.onclick=()=>remove(index)
          button.oncontextmenu=event=>{event.preventDefault();remove(index)}
          item.append(button)
        }
        panel.append(item)
        rows.push(item)
      }
      // Preserve button focus and pointer capture as completion times change.
      const item=rows[index]
      const state=index===0?(lang==='de'?'In Arbeit':'In progress'):String(index+1)
      const eta=launch||(lang==='de'?'Fertig in ca. ':'Ready in about ')+remainingSeconds(ticks,rate)+' s'
      const title=state+' · '+label(job)+' · '+eta
      if(item.title===title)return
      item.title=title
      item.setAttribute('aria-label',title)
      const button=item.firstElementChild
      if(button){
        button.title=(lang==='de'?'Abbrechen':'Cancel')+' · '+title
        button.setAttribute('aria-label',button.title)
      }
    })
    if(rows.length>1){
      const total=launch||(lang==='de'?'Gesamt ca. ':'Total about ')+remainingSeconds(ticks,rate)+' s'
      if(panel.dataset.eta!==total){
        panel.dataset.eta=total
        panel.setAttribute('aria-label',name+' · '+total)
      }
    }
  }
}
