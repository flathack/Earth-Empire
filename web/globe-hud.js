import {actionArt} from './action-art.js'
import {portrait} from './portraits.js'
import {readControls} from './controls.js'
import {ageProgress} from './age-progress.js'

const $=id=>document.getElementById(id)
const portraits={Villager:'villager',Soldier:'spearman',TownCentre:'town',Granary:'granary',Farm:'farm',House:'house',Barracks:'barracks',Archery:'archery',Stable:'stable',Hospital:'hospital',Workshop:'siege',Launchpad:'airfield'}

export function globeHud(t){
  const controls=$('controls'),links=$('matchLinks')
  const stock=Object.entries({food:t('Nahrung','Food'),wood:t('Holz','Wood'),stone:t('Stein','Stone'),gold:'Gold',iron:t('Eisen','Iron')})
    .map(([key,label])=>{
      const item=document.createElement('span'),name=document.createElement('small'),value=document.createTextNode('')
      item.title=name.textContent=label
      item.append(name,value)
      $('stock').append(item)
      return [key,value]
    })
  const population=document.createElement('span'),caption=document.createElement('small'),used=document.createTextNode('')
  population.id='population'
  caption.textContent=t('Bevölkerung','Population')
  population.append(caption,used)
  $('stock').append(population)
  const menus=controls.querySelector('.menus'),flight=$('flight').querySelector('span')
  controls.style.setProperty('--hud',readControls().scale/100)
  function show(active){
    if(controls.hidden===!active)return
    controls.hidden=!active
    if(active)menus.prepend(links)
    else $('match').append(links)
  }
  actionArt($('advance'),'advance')
  const box=$('action'),shortcuts=$('buildShortcuts')
  function buildings(){
    const buttons=[]
    for(const option of box.options){
      const art={TownCentre:'town',Granary:'granary',Farm:'farm',House:'house',Barracks:'barracks',Archery:'archery',Stable:'stable',Hospital:'hospital',Workshop:'siege',Launchpad:'airfield'}[option.value]
      if(!art)continue
      const button=document.createElement('button')
      button.type='button'
      button.title=button.ariaLabel=option.textContent
      button.dataset.build=option.value
      actionArt(button,art)
      button.onclick=()=>{
        box.value=box.value===option.value?'move':option.value
        box.dispatchEvent(new Event('change'))
      }
      buttons.push(button)
    }
    shortcuts.replaceChildren(...buttons)
  }
  function markAction(){
    for(const button of shortcuts.children)button.ariaPressed=String(button.dataset.build===box.value)
  }
  function update(player,entity,age,flights,names,seconds,places){
    population.hidden=!places
    if(places){
      const {active,reserved,capacity}=places
      used.data=active+(reserved?'+'+reserved:'')+'/'+capacity
      population.title=active+t(' aktiv · ',' active · ')+reserved+t(' reserviert · Limit ',' reserved · limit ')+capacity
    }
    $('age').textContent=age
    $('seat').textContent=t('Spieler ','Player ')+(player.seat+1)
    for(const [key,value] of stock)value.data=player.stock[key]
    flight.textContent=flights.map(f=>'↗ '+names[f.to]+' ×'+f.count+' · '+
      (f.ticks?seconds(f.ticks).toFixed(1)+' s':t('wartet auf Platz','waiting for space'))).join(' · ')
    const health=$('health')
    health.hidden=!entity?.max_hp
    if(!health.hidden){
      health.max=entity.max_hp
      health.value=entity.hp
      health.title=health.ariaLabel=t('Trefferpunkte ','Hit points ')+entity.hp+'/'+entity.max_hp
    }
    const morale=$('morale')
    morale.hidden=!entity?.morale
    if(entity?.morale)morale.textContent=t('Moral ','Morale ')+entity.morale
    const kind=entity?.unit??portraits[entity?.kind]
    $('relief').style.setProperty('--portrait',portrait(kind)??'')
    $('relief').hidden=!kind
  }
  return {show,update,buildings,markAction,progress:ageProgress(t)}
}
