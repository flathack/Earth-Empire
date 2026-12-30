import {productionOrder} from './production.js'
import {ageOrder} from './epochs.js'
import {kernel} from './kernel.js'
import {resources} from './tribute.js'
import {researchArt} from './research-art.js'
import {commandArt} from './action-art.js'

export function productionBlock(player,price,length,queued,places=0,free=0){
  const order=productionOrder(length,queued,places,free)
  return order.reason?order:resourceBlock(player,price)
}

export function ageBlock(player,next,length,queued,built){
  const order=ageOrder(length,queued,built,next)
  return order.reason?order:resourceBlock(player,next.price)
}

function resourceBlock(player,price){
  const mask=kernel.missing_resources(...resources.map(key=>player[key]),...resources.map(key=>price[key]??0))
  if(mask)return {reason:'resources',missing:resources.filter((key,i)=>mask&(1<<i))}
  return null
}

// Keep keyboard focus while a worker delivers resources or a tribute arrives.
export function productionButtons(reasonLabel,names){
  const buttons=[]
  function refresh(player,length,entry){
    const {button,tech,queued,hint,places,free}=entry
    const block=entry.built===undefined?productionBlock(player,tech.price,length,queued,places,free):
      ageBlock(player,tech,length,queued,entry.built)
    const costs=block?.missing?.map(key=>Math.ceil(tech.price[key]-player[key])+' '+names[key])
    const reason=block?[reasonLabel(block.reason),costs?.join(' + ')].filter(Boolean).join(' · '):''
    const title=reason?reason+' · '+hint:hint
    if(title!==button.title){
      button.title=title
      button.firstElementChild.dataset.reason=reason
      button.disabled=!!block
      if(places!==undefined)button.dataset.blocked=block?.reason??''
      button.setAttribute('aria-description',title)
    }
  }
  return {
    clear(){buttons.length=0},
    order(button,price,queued,hint,player,length,places,free){
      // Selection, reservations and queued upgrades change the deck signature.
      // Stock changes alone refresh the same buttons without stealing focus.
      const entry={button,tech:{price},queued,hint,places,free}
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

export function productionQueue(panel,lang){
  panel.setAttribute('aria-label',lang==='de'?'Warteschlange':'Production queue')
  let previous=''
  return (queue,label,remove)=>{
    const key=queue?.length?Boolean(remove)+':'+queue.map(j=>j.kind+'/'+(j.unit??'')).join(','):''
    if(key===previous)return
    previous=key
    panel.hidden=!key
    panel.replaceChildren()
    if(!key)return
    queue.forEach((job,index)=>{
      const item=document.createElement('li')
      const name=label(job)
      const kind=job.kind==='refit'?'boat':job.kind==='ferryRefit'?'transport':job.kind
      const art=researchArt(kind)??commandArt(kind,job.unit??kind)
      if(art)item.style.setProperty('--art',art)
      const state=index===0?(lang==='de'?'In Arbeit':'In progress'):String(index+1)
      item.title=state+' · '+name
      item.setAttribute('aria-label',item.title)
      item.dataset.job=job.kind
      if(remove){
        const button=document.createElement('button')
        button.type='button'
        button.title=(lang==='de'?'Abbrechen':'Cancel')+' · '+item.title
        button.setAttribute('aria-label',button.title)
        button.onclick=()=>remove(index)
        button.oncontextmenu=event=>{event.preventDefault();remove(index)}
        item.append(button)
      }
      panel.append(item)
    })
  }
}
