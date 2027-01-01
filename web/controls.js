// Browser preferences only. Orders and placement coordinates stay unchanged.
const powers={storm:'KeyF',quake:'KeyR',hurricane:'KeyH',volcano:'KeyL',malaria:'KeyI',plague:'KeyT'}
const defaults={
  up:'KeyW',left:'KeyA',down:'KeyS',right:'KeyD',turnLeft:'KeyQ',turnRight:'KeyE',
  town:'Space',formation:'KeyM',behaviour:'KeyB',stop:'KeyP',guard:'Alt+KeyG',patrol:'KeyZ',cry:'KeyC',abandon:'Delete',trainVillager:'KeyV',
  advanceAge:'KeyN',cancelJob:'KeyK',...powers
}
export const bindings={...defaults}
const keys=[...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',letter=>'Key'+letter),
  'ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Space','Delete','Alt+KeyG']
const scales=[85,100,115,125]
const storageKey='earth.controls.v1'
export function preferences(value){
  const saved={...value?.bindings}
  // Preserve custom keys when adding a command to older layouts.
  for(const action of ['behaviour','cry','trainVillager','advanceAge','cancelJob',...Object.keys(powers)]){
    if(saved[action]!==undefined)continue
    const used=new Set(Object.values(saved)),code=defaults[action]
    saved[action]=used.has(code)?keys.find(key=>!used.has(key)):code
  }
  const values=Object.keys(defaults).map(action=>saved[action])
  const bindings={...defaults}
  if(values.every(code=>keys.includes(code))&&new Set(values).size===values.length){
    for(const action of Object.keys(defaults))bindings[action]=saved[action]
  }
  return {bindings,scale:scales.includes(value?.scale)?value.scale:100}
}
export function rebind(draft,action,code){
  if(!Object.hasOwn(defaults,action)||!keys.includes(code))return
  const other=Object.keys(draft).find(key=>draft[key]===code)
  if(other)draft[other]=draft[action]
  draft[action]=code
}
// offsetX includes CSS zoom in Chromium, clientWidth does not. Use viewport
// coordinates for both camera jumps and orders, excluding the canvas border.
export function minimapPoint(event,width){
  const map=event.currentTarget,rect=map.getBoundingClientRect()
  const x=(event.clientX-rect.left)*map.offsetWidth/rect.width-map.clientLeft
  const z=(event.clientY-rect.top)*map.offsetHeight/rect.height-map.clientTop
  const world=n=>(Math.min(1,Math.max(0,n))-.5)*width
  return {x:world(x/map.clientWidth),z:world(z/map.clientHeight)}
}
export function keyCode(e){
  return /^[a-z]$/i.test(e.key)?'Key'+e.key.toUpperCase():e.code
}
export function gameKey(e){
  if(e.ctrlKey||e.metaKey||e.repeat||e.isComposing||e.defaultPrevented)return
  if(e.target?.closest?.('input,textarea,select,[contenteditable=true]'))return
  if(e.altKey)return !e.shiftKey&&keyCode(e)==='KeyG'?'Alt+KeyG':undefined
  if(e.shiftKey&&!/^Digit[0-9]$/.test(e.code))return
  if(e.code==='Space'&&e.target?.closest?.('button'))return
  return keyCode(e)
}
function label(code,t){
  const names={ArrowUp:'↑',ArrowLeft:'←',ArrowDown:'↓',ArrowRight:'→',Space:t('Leertaste'),Delete:t('Entf')}
  return names[code]??code.replace('Key','')
}
export const shortcut=(action,t)=>label(bindings[action],t)

export function readControls(){
  try{return preferences(JSON.parse(localStorage.getItem(storageKey)))}catch{return preferences()}
}

export function setupMenuSize(onChange){
  const select=document.getElementById('menu-scale')
  for(const size of scales)select.add(new Option(size+' %',size))
  function apply(scale){
    select.value=String(scale)
    document.documentElement.dataset.hud=scale
    document.documentElement.style.setProperty('--hud',scale/100)
  }
  apply(readControls().scale)
  select.onchange=()=>{
    const current=readControls()
    current.scale=Number(select.value)
    localStorage.setItem(storageKey,JSON.stringify(current))
    apply(current.scale)
    onChange?.(current)
  }
  return apply
}

export function setupControls(t,changed){
  const $=id=>document.getElementById(id)
  const dialog=$('controls'),open=$('controls-open')
  const labels={up:'Vorwärts',left:'Links',down:'Rückwärts',right:'Rechts',turnLeft:'Links drehen',turnRight:'Rechts drehen',
    town:'Stadtzentrum',formation:'Formation',behaviour:'Einheitenverhalten',stop:'Anhalten',guard:'Bewachen',patrol:'Patrouille',cry:'Schlachtruf',abandon:'Bau abbrechen',trainVillager:'Bürger ausbilden',
    advanceAge:'Nächste Epoche',cancelJob:'Auftrag abbrechen',
    storm:'Feuersturm',quake:'Erdbeben',hurricane:'Hurrikan',volcano:'Vulkan',malaria:'Malaria',plague:'Pest'}
  open.title=t('Steuerung')
  open.setAttribute('aria-label',open.title)
  let current=readControls(),draft
  const size=setupMenuSize(value=>{current=value;apply();changed()})
  function apply(){
    Object.assign(bindings,current.bindings)
    size(current.scale)
    const hint=actions=>actions.map(key=>shortcut(key,t)).join(' ')
    $('camera-hint').textContent=hint(['up','left','down','right'])+' · '+t('Kamera')+'   '+t('Rad · Zoom')+'   '+hint(['turnLeft','turnRight'])+' · '+t('Drehen')
  }
  apply()
  function show(){
    for(const [key,code] of Object.entries(draft.bindings))$('key-'+key).value=code
    $('hud-scale').value=draft.scale
  }
  for(const [action,text] of Object.entries(labels)){
    const row=document.createElement('label'),select=document.createElement('select')
    row.textContent=t(text)
    select.id='key-'+action
    for(const code of keys)select.add(new Option(label(code,t),code))
    select.onchange=()=>{
      rebind(draft.bindings,action,select.value)
      show()
    }
    row.append(select)
    $('bindings').append(row)
  }
  for(const scale of scales)$('hud-scale').add(new Option(scale+' %',scale))
  $('hud-scale').onchange=e=>{draft.scale=Number(e.target.value)}
  open.onclick=()=>{
    draft=preferences(current)
    show()
    dialog.showModal()
  }
  $('keys-reset').onclick=()=>{draft=preferences();show()}
  $('keys-cancel').onclick=()=>dialog.close()
  $('keys-save').onclick=()=>{
    current=draft
    localStorage.setItem(storageKey,JSON.stringify(current))
    apply()
    dialog.close()
    changed()
  }
  dialog.onclose=()=>open.blur()
}
