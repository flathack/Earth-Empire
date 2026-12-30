import {portrait} from './portraits.js'
// Tile order follows the original drawings in each strip. Keep the command
// identity independent of translated names, prices and shortcut bindings.
const strips={
  'action-art':['patrol','guard','stop','populate','improve','rally','cancel','demolish',
    'research','advance','storm','quake','fish','transport','priest','prophet'],
  'build-art':['house','settlement','granary','farm','barracks','archery','dock',
    'university','hospital','temple','town','stable'],
  'hud-relief':['capital','villager','soldier','boat']
}
const tiles=new Map()
for(const [file,keys] of Object.entries(strips)){
  keys.forEach((key,i)=>tiles.set(key,`url('/${file}.svg') ${100*i/(keys.length-1)}% center / ${keys.length*100}% 100% no-repeat`))
}
for(const [kind,color,path] of [
  ['fighter','#f2d89b','M20 2Q23 3 23 13L38 19V24L23 21L22 30L28 34V37L20 35L12 37V34L18 30L17 21L2 24V19L17 13Q17 3 20 2Z'],
  ['conscript','#ecd39a','M17 3L35 9V20Q32 31 17 38Q4 31 3 19V9ZM19 7L14 17H17V31H21V17H24Z'],
  ['flaming','#ffae52','M3 32L8 27L12 28L24 16L19 15L37 3L31 21L28 17L15 31L14 36L5 39L9 34ZM6 22Q1 14 12 3Q10 10 16 11Q18 19 10 23Q12 17 9 15Z'],
  ['heal','#8bdfa6','M14 3H26V14H37V26H26V37H14V26H3V14H14Z'],
  ['malaria','#e7c552','M18 18Q0 0 4 17Q6 24 18 20L9 34L20 23L28 35L23 20Q39 23 37 10Q33 5 21 17L18 3Z'],
  ['plague','#d69ee3','M10 26Q-1 6 20 4Q41 6 30 26L26 27L25 35H15L14 27ZM10 15V22H17V15ZM23 15V22H30V15ZM20 22L17 27H23Z']
])tiles.set(kind,`url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill-rule="evenodd" fill="'+color+'" d="'+path+'"/></svg>')}") center / contain no-repeat`)
tiles.set('volcano',`url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill="#92776a" d="M1 36L12 23L16 15L25 14L30 26L39 36Z"/><path fill="#fb6835" d="M9 33L17 14H24L31 31L23 22L20 27L18 19Z"/><path fill="#ffe685" d="M16 14L8 4L19 10L23 1L22 11L33 6L24 15Z"/><circle fill="#ffb258" cx="32" cy="15" r="2"/></svg>')}") center / contain no-repeat`)
tiles.set('hurricane',`url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill="#769da3" d="M37 9C19 1 4 14 9 23Q12 30 3 35C21 40 37 26 31 16Q28 10 37 9Z"/><path fill="#ede5be" d="M39 12C18 3 3 25 21 29C12 21 25 12 39 12M1 28C22 37 37 15 19 11C28 19 15 28 1 28"/><circle cx="20" cy="20" r="3" fill="#16292c"/></svg>')}") center / contain no-repeat`)
for(const kind of ['siege','navalYard','airfield'])tiles.set(kind,portrait(kind))
tiles.set('fighterUpgrade',tiles.get('improve'))
tiles.set('dispatch',tiles.get('patrol'))
tiles.set('recall',tiles.get('airfield'))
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
