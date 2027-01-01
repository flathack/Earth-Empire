import {audioSettings,availableSlot,sounds} from './sound-events.js'
import {buildings,playlist,responseKey,soundPack} from './sound-pack.js'
import {instruments} from './instruments.js'

const labels={music:'Musik',ambient:'Umgebung',effects:'Effekte',ui:'Bedienung',voice:'Sprache',units:'Einheitenstimmen'}
const captions={alarm:'Wir werden angegriffen!',complete:'Gebäude fertig.',
  epoch:'Neue Epoche erreicht.',research:'Forschung abgeschlossen.',
  disaster:'Feuer oder Katastrophe',cry:'Schlachtruf',convert:'Bekehrung',
  strike:'Kampf',cannon:'Geschützfeuer',ram:'Rammbockstoß',work:'Arbeit',oar:'Ruderschlag',
  flyby:'Jäger im Überflug',airburst:'Bordwaffenfeuer',
  submarine:'U-Boot auf Fahrt',torpedo:'Torpedostart',
  transport:'Ruderschlag des Transportboots',warship:'Kriegsschiff auf Fahrt',
  siege:'Rollendes Belagerungsgerät',hooves:'Hufschlag',elephant:'Elefantenschritt'}
const cooldowns={work:.48,flyby:.85,airburst:.3,alarm:2,epoch:2,disaster:1.1,research:.45,convert:.45,cry:.45,ui:.08}
const key='earth.audio.v1'
const $=id=>document.getElementById(id)

export function gameAudio(t,listener){
  let saved
  try{saved=audioSettings(JSON.parse(localStorage.getItem(key)))}catch{saved=audioSettings()}
  let current=saved,ctx,buffers,previous,playing=false,gesture=false,focused=document.hasFocus()
  const buses={},active=[],recent=new Map(),voiceBuffers={}
  let pack,stream,pending,unitSource,request=0
  const nextClip=new Map(),clips=new Map()
  function stopUnit(){
    request++
    pending=null
    if(unitSource)unitSource.stop()
    unitSource=null
  }
  async function respond(action,type,epoch){
    if(!enabled()||!ctx||current.mute)return
    if(!pack||!buffers){pending={action,type,epoch,at:performance.now()};return}
    const key=responseKey(type,epoch,action,pack.voices)
    if(!key){
      if(action==='select'&&pack.effects.includes('building'))
        play({kind:buildings.includes(type)&&buffers[type]?type:'building',rank:4,gain:.65,pan:0})
      return
    }
    const names=pack.voices.get(key)
    if(!names||!current.units||voiceSource)return
    const i=nextClip.get(key)??0,name=names[i]
    nextClip.set(key,(i+1)%names.length)
    const id=++request
    try{
      if(!clips.has(name))clips.set(name,fetch('/effects/'+name+'.wav').then(async response=>{
        if(!response.ok)throw Error('Missing clip')
        return ctx.decodeAudioData(await response.arrayBuffer())
      }))
      const buffer=await clips.get(name)
      if(id!==request||!enabled()||current.mute||!current.units||voiceSource)return
      if(unitSource)unitSource.stop()
      const source=ctx.createBufferSource()
      source.buffer=buffer
      source.connect(buses.units)
      source.onended=()=>{
        if(unitSource===source)unitSource=null
        source.disconnect()
      }
      unitSource=source
      source.start()
    }catch{clips.delete(name)}
  }
  let captionTimer,reportAt=-Infinity,reportPriority=0,voiceSource,voicePending
  const enabled=()=>gesture&&playing&&focused&&!document.hidden
  function stopVoice(){
    voicePending=null
    if(!voiceSource)return
    const source=voiceSource
    voiceSource=null
    source.onended=null
    try{source.stop()}catch{}
    source.disconnect()
  }
  function silence(){
    stream?.(false)
    stopUnit()
    stopVoice()
    for(const {source} of active)source.stop()
    active.length=0
    recent.clear()
    if(ctx&&ctx.state!=='closed')ctx.suspend().catch(()=>{})
  }
  function clearCaption(){
    clearTimeout(captionTimer)
    if(!$('sound-caption'))return
    $('sound-caption').textContent=''
    $('sound-preview').textContent=''
  }
  function playVoice(kind){
    if(!enabled()||!ctx||current.mute||!current.voice||ctx.state!=='running')return
    const buffer=voiceBuffers[kind]
    if(!buffer){voicePending=kind;return}
    if(voiceSource)return
    stopUnit()
    const source=ctx.createBufferSource()
    source.buffer=buffer
    source.connect(buses.voice)
    voiceSource=source
    source.onended=()=>{
      if(voiceSource!==source)return
      voiceSource=null
      source.disconnect()
    }
    source.start()
  }
  async function loadVoices(context){
    const language=document.documentElement.lang.slice(0,2)==='en'?'en':'de'
    const entries=await Promise.all(['alarm','complete'].map(async kind=>{
      try{
        const response=await fetch('/audio/voice-'+language+'-'+kind+'.ogg')
        if(!response.ok)return null
        const buffer=await context.decodeAudioData(await response.arrayBuffer())
        return [kind,buffer]
      }catch{return null}
    }))
    if(ctx!==context)return
    for(const entry of entries)if(entry)voiceBuffers[entry[0]]=entry[1]
    if(voicePending){const kind=voicePending;voicePending=null;playVoice(kind)}
  }
  async function loadRecorded(context){
    const names=['airburst','alarm','ambient','cannon','complete','convert','cry','disaster','elephant','epoch','flyby','hooves','music','oar','ram','research','siege','strike','submarine','torpedo','transport','ui','warship','work']
    const entries=await Promise.all(names.map(async name=>{
      const response=await fetch('/audio/'+name+'.ogg')
      if(!response.ok)throw Error('audio '+name)
      return [name,await context.decodeAudioData(await response.arrayBuffer())]
    }))
    const bank=Object.fromEntries(entries)
    // Bundled effects or a private, read-only mount. Missing or broken
    // samples keep their bundled fallback, including the shared work sound.
    const allowed=new Set([...names.filter(n=>n!=='music'&&n!=='ambient'),'wood','mine','food','seal','scroll',...buildings])
    try{
      pack=soundPack(await (await fetch('/effects/index.json')).json())
      const list=pack.effects
      await Promise.all(list.filter(n=>allowed.has(n)).map(async name=>{
        try{
          const response=await fetch('/effects/'+name+'.wav')
          if(response.ok)bank[name]=await context.decodeAudioData(await response.arrayBuffer())
        }catch{}
      }))
    }catch{}
    return bank
  }
  function report(kind){
    // A routine subtitle must never hide an attack or a spoken completion.
    const priority=kind==='alarm'?2:kind==='complete'?1:0
    const now=performance.now()
    if(!enabled()||(now-reportAt<2200&&priority<=reportPriority))return
    if(!current.captions&&(!priority||current.mute||!current.voice))return
    if(current.captions){
      clearCaption()
      const area=$('controls').open?'sound-preview':'sound-caption'
      $(area).textContent=t(captions[kind])
      captionTimer=setTimeout(clearCaption,2000)
    }
    reportAt=now
    reportPriority=priority
    if(priority&&!current.mute&&current.voice){
      if(kind==='alarm')stopVoice()
      playVoice(kind)
    }
  }
  function sourceFor(kind){
    const source=ctx.createBufferSource()
    source.buffer=buffers[kind]
    return source
  }
  function start(){
    const context=new AudioContext()
    ctx=context
    const limiter=context.createDynamicsCompressor()
    limiter.connect(context.destination)
    for(const name of Object.keys(labels)){
      const bus=buses[name]=context.createGain()
      bus.gain.value=current[name]/100
      bus.connect(limiter)
    }
    const begin=loaded=>{
      if(ctx!==context)return
      buffers=loaded
      pack??=soundPack()
      function loop(name){
        const source=sourceFor(name)
        source.loop=true
        source.connect(buses[name])
        source.start()
      }
      if(pack.tracks.length&&context.createMediaElementSource){
        stream=playlist(context,buses.music,pack.tracks,()=>loop('music'))
        stream(enabled()&&!current.mute&&current.music>0)
      }else loop('music')
      loop('ambient')
      const first=pending
      pending=null
      if(first&&performance.now()-first.at<2000)respond(first.action,first.type,first.epoch)
    }
    loadRecorded(context).then(begin).catch(()=>{
      if(ctx!==context)return
      begin(instruments(context))
    })
    loadVoices(context).catch(()=>{})
  }
  function apply(settings=current){
    current=settings
    if(!enabled()||!settings.captions)clearCaption()
    if(!enabled()||settings.mute)return silence()
    if(!settings.voice)stopVoice()
    if(!settings.units)stopUnit()
    stream?.(settings.music>0)
    if(!window.AudioContext)return
    try{
      if(!ctx)start()
      for(const [name,bus] of Object.entries(buses))
        bus.gain.setTargetAtTime(settings[name]/100,ctx.currentTime,.015)
      ctx.resume().catch(()=>{})
    }catch{
      // Denied audio must never interrupt the socket or input handler.
      ctx?.close().catch(()=>{})
      ctx=null
    }
  }
  function play({kind,rank,gain,pan,sample}){
    if(!enabled()||!ctx||!buffers||!buffers[kind]||current.mute||ctx.state!=='running')return
    const bus=kind==='ui'?'ui':'effects'
    if(!current[bus]||ctx.currentTime<(recent.get(kind)??0))return
    const slot=availableSlot(active,rank)
    if(slot<0)return
    recent.set(kind,ctx.currentTime+(cooldowns[kind]??.14))
    const source=sourceFor(sample&&buffers[sample]?sample:kind)
    const level=ctx.createGain(),stereo=ctx.createStereoPanner()
    level.gain.value=gain
    stereo.pan.value=pan
    source.connect(level).connect(stereo).connect(buses[bus])
    const entry={rank,source}
    source.onended=()=>{
      const i=active.indexOf(entry)
      if(i>=0)active.splice(i,1)
      source.disconnect()
      level.disconnect()
      stereo.disconnect()
    }
    active[slot]?.source.stop()
    active[slot]=entry
    source.start()
  }
  function interact(event){
    if(!event.isTrusted||event.repeat)return
    if(!gesture||!current.mute&&ctx?.state==='suspended'){
      gesture=true
      apply()
    }
  }
  for(const name of ['pointerdown','keydown','click'])window.addEventListener(name,interact,true)
  window.addEventListener('blur',()=>{focused=false;apply()})
  window.addEventListener('focus',()=>{focused=true;apply()})
  document.addEventListener('visibilitychange',()=>apply())
  const panel=$('sound-settings')
  if(panel)for(const [name,label] of Object.entries(labels)){
    const row=document.createElement('label')
    const slider=document.createElement('input')
    slider.type='range'
    slider.id='sound-'+name
    const output=document.createElement('output')
    output.htmlFor.add(slider.id)
    row.append(t(label),slider,output)
    panel.append(row)
  }
  const fields=Object.keys(saved)
  function show(settings){
    for(const name of fields){
      const field=$('sound-'+name)
      if(field.type==='checkbox')field.checked=settings[name]
      else{
        field.value=settings[name]
        field.nextElementSibling.value=settings[name]+' %'
      }
    }
  }
  function read(){
    const values={}
    for(const name of fields){
      const field=$('sound-'+name)
      values[name]=field.type==='checkbox'?field.checked:field.valueAsNumber
    }
    return audioSettings(values)
  }
  function installPanel(){
    show(saved)
    panel.oninput=()=>{
      const draft=read()
      show(draft)
      apply(draft)
    }
    $('sound-test').onclick=()=>{
      // Each explicit audition should reflect the current sliders, even
      // inside the normal UI debounce or during the previous sample.
      recent.delete('ui')
      stopVoice()
      confirm()
      reportAt=-Infinity
      report('complete')
    }
    $('keys-save').addEventListener('click',()=>{
      saved=read()
      try{localStorage.setItem(key,JSON.stringify(saved))}catch{}
    })
    $('controls').addEventListener('close',()=>{clearCaption();show(saved);apply(saved)})
  }
  const confirm=(sample='ui')=>play({kind:'ui',rank:6,gain:.65,pan:0,sample})
  if(panel)installPanel()
  return {confirm,respond,
    activate(on){playing=on;apply()},
    effect(kind){play({kind,rank:3,gain:.55,pan:0})},
    sync(game,player){
      const live=!!game&&game.winner==null
      if(playing!==live){playing=live;apply()}
      if(enabled()&&previous&&(current.captions||!current.mute&&(current.music||current.effects||current.voice))){
        const events=sounds(previous,game,player,listener())
        if(events.some(event=>event.kind==='alarm'))stream?.battle()
        if(events.length)report(events[0].kind)
        for(const event of events)play(event)
      }
      previous=live?game:null
    }
  }
}
