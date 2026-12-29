import {checkCampaign,example} from './scenarios.js'

const key='earth:campaign:1'
export function campaign(){
  const raw=localStorage.getItem(key)
  if(raw){
    const state=JSON.parse(raw)
    checkCampaign(state.pack)
    if(!Number.isInteger(state.open)||state.open<1||state.open>state.pack.chapters.length)throw Error('Stand ungültig')
    return state
  }
  return {pack:example(),open:1}
}
export function saveCampaign(pack){
  checkCampaign(pack)
  let state
  try{state=campaign()}catch{}
  if(!state||JSON.stringify(pack)!==JSON.stringify(state.pack))state={pack,open:1}
  localStorage.setItem(key,JSON.stringify(state))
  return state
}
export function launch(pack,index){
  const state=saveCampaign(pack)
  if(index<0||index>=state.open)throw Error('Kapitel gesperrt')
  state.index=index
  state.room='Story-'+Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(36)).join('-')
  localStorage.setItem(key,JSON.stringify(state))
  location.assign('/?room='+state.room+'&solo=1&chapter='+(index+1))
}

export function playMission(params,room,scene){
  if(!params.has('chapter')||!params.has('solo'))return {}
  const state=campaign(),index=Number(params.get('chapter'))-1
  if(state.room!==room||index!==state.index||index>=state.open){
    location.replace('/editor.html')
    return {}
  }
  const $=id=>document.getElementById(id)
  const scenario=state.pack.chapters[index]
  const english=document.documentElement.lang==='en'
  const label=(a,b)=>english?b:a
  const panel=document.createElement('aside')
  panel.id='mission'
  panel.hidden=true
  panel.innerHTML='<b id="mission-title"></b><div id="objective"></div><div role="status" id="dispatch"></div><a id="return-editor" href="/editor.html"></a><button id="restart"></button><button id="next-chapter" hidden></button>'
  document.body.append(panel)
  $('return-editor').textContent=label('Zum Editor','Editor')
  $('restart').textContent=label('Neustart','Restart')
  $('next-chapter').textContent=label('Weiter','Next')
  function current(){
    const latest=campaign()
    if(latest.room===room)return latest
    $('dispatch').textContent=label('Kampagne wurde in einem anderen Tab geändert.','Campaign changed in another tab.')
  }
  for(const [id,n] of [['restart',index],['next-chapter',index+1]]){
    $(id).onclick=()=>{if(current())launch(state.pack,n)}
  }
  let message,camera,animation,finished=false
  function pan(point){
    cancelAnimationFrame(animation)
    const start=performance.now(),{x,z}=scene.center
    function move(now){
      const t=Math.max(0,Math.min(1,(now-start)/1200)),u=t*t*(3-2*t)
      scene.center.set(x+(point.x-x)*u,0,z+(point.z-z)*u)
      if(t<1)animation=requestAnimationFrame(move)
    }
    animation=requestAnimationFrame(move)
  }
  function sync({mission,winner,tick}){
    if(!mission||finished)return
    if(panel.hidden){
      panel.hidden=false
      $('mission-title').textContent=(index+1)+' · '+mission.title
      $('objective').textContent=mission.objective
      panel.title=mission.players.join(' · ')
    }
    if(mission.message&&message!==mission.message.tick){
      message=mission.message.tick
      $('dispatch').textContent=mission.message.text
      $('dispatch').dataset.tick=message
    }
    if(mission.camera&&camera!==mission.camera.tick){
      camera=mission.camera.tick
      if(tick-camera<10)pan(mission.camera)
    }
    if(winner==null)return
    finished=true
    const latest=current()
    if(winner!==0||!latest)return
    const last=index+1===state.pack.chapters.length
    latest.open=Math.max(latest.open,Math.min(index+2,state.pack.chapters.length))
    localStorage.setItem(key,JSON.stringify(latest))
    $('next-chapter').hidden=last
    $('dispatch').textContent=last?label('Kampagne abgeschlossen','Campaign complete'):
      label('Nächstes Kapitel freigeschaltet','Next chapter unlocked')
  }
  return {scenario,sync}
}
