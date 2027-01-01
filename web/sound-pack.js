// Local filenames are identifiers, never URLs or paths supplied by the manifest.
const valid=name=>typeof name==='string'&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(name)
const files=list=>Array.isArray(list)?[...new Set(list.filter(valid))]:[]
const roles=new Set(['villager','soldier','boat','priest','prophet'])
export const buildings=['town','barracks','archery','stable','temple','dock','university','hospital','airfield','building']

export function soundPack(raw){
  const voices=new Map()
  for(const [key,value] of Object.entries(raw?.voices??{})){
    const clips=files(value).slice(0,8)
    if(clips.length&&/^(villager|soldier|boat|priest|prophet)-[123]-(select|order|attack)$/.test(key))
      voices.set(key,clips)
  }
  return {effects:files(Array.isArray(raw)?raw:raw?.effects),voices,tracks:files(raw?.tracks).slice(0,32)}
}

export function responseKey(type,epoch,action,voices){
  if(!roles.has(type))return
  const prefix=type+'-'+(epoch<=6?1:epoch<=9?2:3)+'-'
  if(action==='attack'&&voices.has(prefix+'attack'))return prefix+'attack'
  return prefix+(action==='select'?'select':'order')
}

// Stream one track at a time through the same volume control as bundled music.
export function playlist(ctx,bus,tracks,fallback){
  const media=new Audio()
  const source=ctx.createMediaElementSource(media)
  source.connect(bus)
  let index=0,failures=0,active=false,failed=false
  function next(error){
    if(failed)return
    if(error&&++failures>=tracks.length){
      failed=true
      source.disconnect()
      fallback()
      return
    }
    index=(index+1)%tracks.length
    play()
  }
  function play(){
    if(!active||failed)return
    const path='/effects/'+tracks[index]+'.mp3'
    if(media.getAttribute('src')!==path)media.src=path
    media.play().catch(error=>{
      if(active&&error.name!=='AbortError'&&!media.error)next(true)
    })
  }
  media.onplaying=()=>{failures=0}
  media.onended=()=>next(false)
  media.onerror=()=>next(true)
  function toggle(on){
    if(active===on)return
    active=on
    if(on)play()
    else media.pause()
  }
  // Jump only on a fresh warning, never restart an ongoing battle cue.
  toggle.battle=()=>{
    const cue=tracks.indexOf('siege')
    if(!active||failed||cue<0||index===cue)return
    index=cue
    play()
  }
  return toggle
}
