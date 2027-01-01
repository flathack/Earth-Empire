import {landscapes,mapSizes,defaultMapSize} from './map-labels.js'
import {epochs,worldLimits} from './epochs.js'
import {kernel} from './kernel.js'

// Invitations deliberately omit map parameters. Fill in the authoritative
// selection once, without changing the reconnect request or an open editor.
export function syncGeneratedMap(lobby,settings){
  if(lobby.open||settings?.mapType!=='generated')return
  const {mapType,mapShape,mapSize,terrainKind,seed,count}=lobby.querySelector('form').elements
  mapType.value='generated'
  mapType.dispatchEvent(new Event('change'))
  mapShape.value=settings.mapShape==='globe'&&kernel.map_shape_playable(1)?'globe':'rectangle'
  mapSize.value=settings.mapSize
  terrainKind.value=settings.terrainKind
  seed.value=settings.seed
  seed.setCustomValidity('')
  count.value=settings.mapPlayers
}

export function setupSettings(lobby, params) {
  const language = document.documentElement.lang === 'en' ? 'en' : 'de'
  if (language === 'en') {
    for (const label of lobby.querySelectorAll('[data-en]')) label.textContent = label.dataset.en
  }
  const form = lobby.querySelector('form')
  const {profile, startEpoch, endEpoch, stock, moraleMode, difficulty, mapType, mapShape, seed, terrainKind, mapSize, count} = form.elements
  const solo=params.has('solo'),teamRoom=!solo&&(params.get('lobby')==='1'||params.get('observe')==='1')
  const {speed,lockTeams,lockObservers,civilizations}=form.elements
  if(teamRoom&&['preset','custom'].includes(params.get('civilizations')))civilizations.value=params.get('civilizations')
  if(solo&&['0.5','1','2'].includes(params.get('speed')))speed.value=params.get('speed')
  lockTeams.checked=teamRoom&&params.get('lockTeams')==='1'
  lockObservers.checked=teamRoom&&params.get('lockObservers')==='1'
  const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
  mapType.value=['plains','generated'].includes(params.get('mapType'))?params.get('mapType'):'river'
  const globeReady=kernel.map_shape_playable(1)
  const globeOption=mapShape.querySelector('option[value="globe"]')
  if(globeOption)globeOption.disabled=!globeReady
  mapShape.value=params.get('mapShape')==='globe'&&globeReady?'globe':'rectangle'
  for(const [field,labels,fallback] of [[terrainKind,landscapes,1],[mapSize,mapSizes,defaultMapSize]]){
    labels[language].forEach((value,i)=>field.add(new Option(value,i)))
    field.value=params.get(field.name)??String(fallback)
    if(!field.value)field.value=String(fallback)
  }
  const atlas=lobby.querySelector('#open-atlas')
  atlas.onclick=event=>{
    const params=new URLSearchParams({lang:language})
    if(mapType.value==='generated'){
      if(!seed.reportValidity()||!count.reportValidity()){event.preventDefault();return}
      if(!seed.value)seed.value=randomSeed()
      params.set('kind',terrainKind.value)
      params.set('size',mapSize.value)
      params.set('seats',count.valueAsNumber)
      params.set('seed',seed.valueAsNumber)
    }
    atlas.href='/atlas.html?'+params
  }
  function updateMap(){
    seed.disabled=mapType.value==='river'
    for(const field of [mapShape,terrainKind,mapSize]){
      if(field===mapShape&&lobby.dataset.mode==='multi')continue
      field.disabled=mapType.value!=='generated'
      field.closest('label').hidden=field.disabled
    }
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
    if(mapType.value!=='generated')formData.delete('mapShape')
    if(!civilizations.value)formData.delete('civilizations')
    if(params.has('lang'))formData.set('lang',language)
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
  const {wonderTarget,wonderSeconds}=form.elements
  for(let i=1;i<=6;i++)wonderTarget.add(new Option(String(i),String(i)))
  if(/^[1-6]$/.test(params.get('wonderTarget')))wonderTarget.value=params.get('wonderTarget')
  if(['60','180','300','600'].includes(params.get('wonderSeconds')))wonderSeconds.value=params.get('wonderSeconds')
  wonderTarget.onchange=()=>{wonderSeconds.disabled=!wonderTarget.value}
  wonderTarget.onchange()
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
    ...(!seed.disabled?{mapType:mapType.value,seed:seed.valueAsNumber}:{}),
    ...(mapType.value==='generated'?{
      mapShape:mapShape.value,
      terrainKind:Number(terrainKind.value),mapSize:Number(mapSize.value),
      mapPlayers:solo?2:Number(params.get('count')||2)
    }:{}),
    ...(reveal.checked?{revealMap:true}:{}),
    startEpoch: Number(startEpoch.value),
    endEpoch: Number(endEpoch.value),
    ...(wonderTarget.value?{wonderTarget:Number(wonderTarget.value),wonderSeconds:Number(wonderSeconds.value)}:{}),
    ...(limit.value?{worldLimit:Number(limit.value)}:{}),
    moraleMode:moraleMode.value,
    ...(solo||teamRoom?{difficulty:difficulty.value}:{}),
    ...(solo?{speed:Number(speed.value)}:{}),
    ...(civilizations.value?{civilizations:civilizations.value}:{}),
    ...(lockTeams.checked?{lockTeams:true}:{}),
    ...(lockObservers.checked?{lockObservers:true}:{}),
    stock: stock.value
  }
}
