import {matchRate} from './hud-time.js'
import {portrait,portraitId} from './portraits.js'
import {kernel} from './kernel.js'
import {skyLabel} from './sky-state.js'

const $=id=>document.getElementById(id)
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value}
const pad=value=>String(value).padStart(2,'0')

export function matchHud(lang,groupAction,selectIdle,onFrameRate){
  const en=lang==='en'
  const clock=$('game-time')
  let showRate=false,rate='…',time=''
  const display=()=>text(clock,showRate?rate+' FPS':time)
  onFrameRate(value=>{
    rate=value.toFixed(value<10?1:0)
    if(showRate)display()
  })
  clock.title=en?'Switch between game time and frame rate':'Zwischen Spielzeit und Bildrate wechseln'
  clock.onclick=()=>{
    showRate=!showRate
    clock.setAttribute('aria-pressed',String(showRate))
    display()
  }
  const controls=$('groups'),idle=$('idle')
  controls.setAttribute('aria-label',en?'Control groups':'Kontrollgruppen')
  if(en)$('mouse-hint').firstChild.nodeValue='Left click · Select   Right click · Order'
  const buttons=new Map()
  for(const slot of '1234567890'){
    const button=document.createElement('button')
    button.textContent=slot
    button.title=(en?'Group ':'Gruppe ')+slot+(en?' · Shift + click to assign · Double click to center':
      ' · Umschalt + Klick zum Speichern · Doppelklick zum Zentrieren')
    button.onclick=event=>groupAction(slot,event)
    controls.append(button)
    buttons.set(slot,button)
  }
  idle.title=en?'Next idle citizen · Shift to add':'Nächster untätiger Bürger · Umschalt zum Hinzufügen'
  idle.onclick=event=>selectIdle(event.shiftKey)
  return (game,player,units,groups,watching)=>{
    const seconds=Math.floor(game.tick/10)
    time=Math.floor(seconds/60)+':'+pad(seconds%60)+' · '+matchRate(game)+'×'
    display()
    const relief=$('relief'),kind=portraitId(units[0])??'city'
    if(relief.dataset.kind!==kind){
      relief.dataset.kind=kind
      relief.style.setProperty('--portrait',portrait(kind)??'')
    }
    controls.hidden=idle.hidden=watching
    if(watching)return
    let count=0
    const owned=groups.size?new Set():null
    for(const entity of game.entities){
      if(entity.owner!==player)continue
      owned?.add(entity.id)
      if(entity.type==='villager'&&!entity.order)count++
    }
    text(idle,(en?'Idle':'Untätig')+' · '+count)
    idle.disabled=!count
    for(const [slot,button] of buttons){
      const ids=groups.get(slot)
      const n=ids?.filter(id=>owned.has(id)).length??0
      const value=String(n)
      if(button.dataset.count!==value){
        button.dataset.count=value
        button.setAttribute('aria-label',(en?'Group ':'Gruppe ')+slot+' · '+n)
      }
      const selected=n>0&&n===units.length&&units.every(e=>ids.includes(e.id))
      if(button.getAttribute('aria-pressed')!==String(selected))button.setAttribute('aria-pressed',selected)
    }
  }
}

export function idleCitizen(entities,player,cursor){
  let next=0
  for(const e of entities)if(e.owner===player&&e.type==='villager')
    next=kernel.next_idle_citizen(cursor,next,e.id,!!e.order)
  return next?entities.find(e=>e.id===next):null
}

// Season, time of day and weather. A click keeps the local view at a fair
// spring morning, for example on a dim screen. The match is not affected.
export function skyButton(read,lang){
  const button=$('sky-time'),key='sky-cycle',en=lang==='en'
  let on=localStorage.getItem(key)!=='off'
  button.title=en?'Season, time of day and weather · Click for permanent daylight':
    'Jahreszeit, Tageszeit und Wetter · Klick für dauerhaftes Tageslicht'
  function show(){
    const sky=read(on)
    button.hidden=!sky
    button.setAttribute('aria-pressed',String(on))
    if(sky)text(button,on?skyLabel(sky,lang):en?'Daylight':'Tageslicht')
  }
  button.onclick=()=>{
    on=!on
    localStorage.setItem(key,on?'on':'off')
    show()
  }
  show()
  return setInterval(show,500)
}
