import {portrait} from './portraits.js'
import {wonderTypes} from './wonders.js'
// Tile order follows the original drawings in each strip. Keep the command
// identity independent of translated names, prices and shortcut bindings.
const strips={
  'action-art':['patrol','guard','stop','populate','improve','rally','cancel','demolish',
    'research','advance','storm','quake','fish','transport','priest','prophet'],
  'ability-art':['fighter','conscript','flaming','heal','malaria','plague','volcano','hurricane',
    'fighterUpgrade','dispatch','recall'],
  'build-art':['house','settlement','granary','farm','barracks','archery','dock',
    'university','hospital','temple','town','stable'],
  'hud-relief':['capital','villager','soldier','boat']
}
const tiles=new Map()
for(const [file,keys] of Object.entries(strips)){
  keys.forEach((key,i)=>tiles.set(key,`url('/${file}.svg') ${100*i/(keys.length-1)}% center / ${keys.length*100}% 100% no-repeat`))
}
for(const kind of ['siege','navalYard','airfield',...wonderTypes])tiles.set(kind,portrait(kind))
tiles.set('hunter',portrait('hunter-0'))
export const commandArt=(kind,unit)=>portrait(unit)??tiles.get(kind)
export function actionArt(button,kind,unit){
  if(unit)button.dataset.unit=unit
  button.dataset.command=kind
  button.style.setProperty('--art',commandArt(kind,unit))
}

// The help panel lives outside the scrolling commands. Re-evaluate the
// hovered button even when it is disabled or replaced under a still pointer.
export function actionHelp(actions,help){
  const refresh=event=>{
    const focus=actions.querySelector('button:focus-visible')
    const button=event.type==='focusin'?focus:actions.querySelector('button:hover')??focus
    help.hidden=!button
    if(button)help.textContent=[button.textContent,button.title].filter(Boolean).join(' · ')
  }
  for(const event of ['pointerover','pointerleave','focusin','focusout','scroll'])
    actions.addEventListener(event,refresh)
  new MutationObserver(refresh).observe(actions,{childList:true,subtree:true,attributes:true,attributeFilter:['title']})
}
