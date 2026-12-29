import {epochs,worldLimits} from './epochs.js'

export function setupSettings(lobby, params) {
  const language = document.documentElement.lang === 'en' ? 'en' : 'de'
  if (language === 'en') {
    for (const label of lobby.querySelectorAll('[data-en]')) label.textContent = label.dataset.en
  }
  const form = lobby.querySelector('form')
  const {profile, startEpoch, endEpoch, stock, moraleMode, difficulty, mapType, seed} = form.elements
  const solo=params.has('solo'),teamRoom=!solo&&(params.get('lobby')==='1'||params.get('observe')==='1')
  const {speed,lockTeams,lockObservers}=form.elements
  if(solo&&['0.5','1','2'].includes(params.get('speed')))speed.value=params.get('speed')
  lockTeams.checked=teamRoom&&params.get('lockTeams')==='1'
  lockObservers.checked=teamRoom&&params.get('lockObservers')==='1'
  const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
  mapType.value=params.get('mapType')==='plains'?'plains':'river'
  function updateMap(){
    seed.disabled=mapType.value!=='plains'
    seed.placeholder=seed.disabled?'—':language==='en'?'Random if empty':'Leer für Zufallswert'
  }
  seed.title=language==='en'?'Whole number from 0 to 4294967295 or leave blank for a random seed.':
    'Ganze Zahl von 0 bis 4294967295 oder leer lassen für einen Zufallswert.'
  seed.oninput=()=>{
    seed.setCustomValidity('')
    if(!seed.validity.valid)seed.setCustomValidity(seed.title)
  }
  mapType.onchange=()=>{
    if(mapType.value==='river'){
      seed.value=''
      seed.setCustomValidity('')
    }
    updateMap()
  }
  updateMap()
  if(!seed.disabled){
    const raw=params.get('seed')
    seed.value=/^[0-9]{1,10}$/.test(raw)&&Number(raw)<=Number(seed.max)?raw:String(randomSeed())
  }
  // Both the native multiplayer form and solo's FormData use this hook.
  // Leave an empty field empty so the next submission draws a fresh seed.
  form.addEventListener('formdata',({formData})=>{
    if(seed.disabled){
      formData.delete('mapType')
      formData.delete('seed')
    }else{
      formData.set('seed',String(seed.value===''?randomSeed():seed.valueAsNumber))
    }
  })
  // URL options configure a new match. Only a deliberately submitted choice
  // can replace a local preference, never an invitation or a state packet.
  const key='ai-difficulty'
  const levels=['easy','medium','hard']
  const requested=params.get('difficulty'),preferred=localStorage.getItem(key)
  difficulty.value=levels.includes(requested)?requested:levels.includes(preferred)?preferred:'medium'
  let edited=false
  difficulty.onchange=()=>{edited=true}
  function remember(){
    if(edited)localStorage.setItem(key,difficulty.value)
  }
  form.addEventListener('submit',remember)
  lobby.querySelector('#solo').addEventListener('click',remember)
  if(['standard','tournament'].includes(params.get('moraleMode')))moraleMode.value=params.get('moraleMode')
  const reveal=form.elements.revealMap
  reveal.checked=params.get('revealMap')==='1'
  const limit=form.elements.worldLimit
  for(const n of worldLimits)limit.add(new Option(String(n),String(n)))
  if(worldLimits.includes(Number(params.get('worldLimit'))))limit.value=String(Number(params.get('worldLimit')))
  profile.value = params.get('profile') === 'AoC' ? 'AoC' : 'EE'
  stock.value = params.get('stock') === 'deathmatch' ? 'deathmatch' : 'river'
  const maxEpoch = () => profile.value === 'AoC' ? 15 : 14
  const readEpoch = (name, fallback) => {
    const raw = params.get(name)
    return /^([1-9]|1[0-5])$/.test(raw) ? Math.min(Number(raw), maxEpoch()) : fallback
  }

  function populate(select, min, selected) {
    select.replaceChildren()
    for (let i = min; i <= maxEpoch(); i++) {
      select.add(new Option(i+' · '+epochs[i][language], String(i)))
    }
    select.value = String(Math.max(min, Math.min(selected, maxEpoch())))
  }

  populate(startEpoch, 1, readEpoch('startEpoch', 3))
  populate(endEpoch, Number(startEpoch.value), readEpoch('endEpoch', maxEpoch()))
  startEpoch.onchange = () => populate(endEpoch, Number(startEpoch.value), Number(endEpoch.value))
  profile.onchange = () => {
    // Follow the profile limit unless the player chose an earlier final epoch.
    const capped = endEpoch.selectedIndex === endEpoch.length - 1
    populate(startEpoch, 1, Number(startEpoch.value))
    populate(endEpoch, Number(startEpoch.value), capped ? maxEpoch() : Number(endEpoch.value))
  }
  if (params.get('lite') === '1') {
    const lite = document.createElement('input')
    lite.type = 'hidden'
    lite.name = 'lite'
    lite.value = '1'
    form.append(lite)
  }

  // Snapshot the initial URL. Editing an open form must not alter reconnects.
  return {
    profile: profile.value,
    ...(!seed.disabled?{mapType:'plains',seed:seed.valueAsNumber}:{}),
    ...(reveal.checked?{revealMap:true}:{}),
    startEpoch: Number(startEpoch.value),
    endEpoch: Number(endEpoch.value),
    ...(limit.value?{worldLimit:Number(limit.value)}:{}),
    moraleMode:moraleMode.value,
    ...(solo||teamRoom?{difficulty:difficulty.value}:{}),
    ...(solo?{speed:Number(speed.value)}:{}),
    ...(lockTeams.checked?{lockTeams:true}:{}),
    ...(lockObservers.checked?{lockObservers:true}:{}),
    stock: stock.value
  }
}
