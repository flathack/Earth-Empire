export function playback({send,show,restore,language}){
  const en=language==='en'
  const label=(de,english)=>en?english:de
  const pad=value=>String(value).padStart(2,'0')
  const clock=tick=>pad(Math.floor(tick/600))+':'+pad(Math.floor(tick/10)%60)+(en?'.':',')+tick%10
  const launch=document.createElement('div')
  launch.id='replay-launch'
  launch.hidden=true
  launch.innerHTML=`
    <button id="watch-replay" type="button">${label('Wiederholung ansehen','Watch replay')}</button>
    <div id="replay-error" role="alert" hidden>${label('Wiederholung nicht verfügbar.','Replay unavailable.')}</div>`
  document.body.append(launch)

  const controls=document.createElement('div')
  controls.id='replay-controls'
  controls.setAttribute('role','group')
  controls.setAttribute('aria-label',label('Wiederholung','Replay'))
  controls.hidden=true
  const icon=(id,text,path)=>`<button id="replay-${id}" type="button" aria-label="${text}" title="${text}">
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="${path}"/></svg></button>`
  const playPath='M5 3 17 10 5 17Z',pausePath='M4 3H8V17H4ZM12 3H16V17H12Z'
  const playText=label('Abspielen','Play')
  controls.innerHTML=`
    <span id="replay-label">${label('Wiederholung','Replay')}</span>
    ${icon('start',label('Zum Anfang','Go to start'),'M2 3H4V17H2ZM11 3 5 10 11 17ZM18 3 12 10 18 17Z')}
    ${icon('back',label('Ein Schritt zurück','Previous tick'),'M3 3H5V17H3ZM16 3 6 10 16 17Z')}
    ${icon('play',playText,playPath)}
    ${icon('next',label('Ein Schritt vor','Next tick'),'M15 3H17V17H15ZM4 3 14 10 4 17Z')}
    <input id="replay-range" type="range" min="0" max="0" step="1" aria-label="${label('Zeitpunkt','Position')}">
    <span id="replay-time"></span>
    <select id="replay-speed" aria-label="${label('Geschwindigkeit','Speed')}">
      <option value="0.5">${en?'0.5':'0,5'}×</option><option value="1" selected>1×</option>
      <option value="2">2×</option><option value="4">4×</option>
    </select>
    ${icon('close',label('Zurück zum Ergebnis','Back to result'),'M4 2.6 10 8.6 16 2.6 17.4 4 11.4 10 17.4 16 16 17.4 10 11.4 4 17.4 2.6 16 8.6 10 2.6 4Z')}`
  document.querySelector('header').append(controls)
  const watch=document.getElementById('watch-replay')
  const get=id=>document.getElementById('replay-'+id)
  const play=get('play'),rate=get('speed'),range=get('range'),time=get('time')
  const first=get('start'),back=get('back'),next=get('next'),error=get('error')
  let active=false,ready=false,playing=false,dragging=false,restart=false
  let start=0,end=0,tick=0

  function position(value){
    const text=clock(value)+' / '+clock(end)
    time.textContent=text
    range.setAttribute('aria-valuetext',text)
  }
  function finish(failed=false){
    if(!active)return
    active=false
    controls.hidden=true
    launch.hidden=false
    error.hidden=!failed
    restore()
  }
  function request(action,data={}){
    if(send({type:'playback',action,...data})===false)finish(true)
  }
  function sync(game){
    if(active)return
    launch.hidden=game.winner==null
    if(launch.hidden)error.hidden=true
  }
  watch.onclick=()=>{
    if(active)return
    active=true
    launch.hidden=error.hidden=true
    ready=playing=dragging=restart=false
    controls.hidden=false
    time.textContent=label('Lädt …','Loading …')
    range.min=range.max=range.value='0'
    for(const input of [first,back,play,next,range,rate])input.disabled=true
    request('start')
  }
  get('close').onclick=()=>{
    request('stop')
    finish()
  }
  const seek=value=>request('seek',{tick:Math.max(start,Math.min(end,value))})
  const resume=()=>request('play',{speed:Number(rate.value)})
  first.onclick=()=>seek(start)
  back.onclick=()=>seek(tick-1)
  next.onclick=()=>seek(tick+1)
  play.onclick=()=>{
    if(playing)request('pause')
    else if(tick===end){
      restart=true
      seek(start)
    }else resume()
  }
  rate.onchange=()=>{if(playing)resume()}
  // Preview locally during a drag. Only the release requests a simulation seek.
  range.oninput=()=>{
    dragging=true
    position(range.valueAsNumber)
  }
  range.onchange=()=>{
    dragging=false
    seek(range.valueAsNumber)
  }
  range.onpointercancel=()=>{
    dragging=false
    range.value=tick
    position(tick)
  }
  // Keep the game hotkeys from selecting a town while operating the controls.
  for(const area of [controls,launch])area.onkeydown=event=>{
    if(event.code==='Space'||event.target.matches('input,select'))event.stopPropagation()
  }

  function receive(packet){
    if(!active)return
    if(packet.error)return finish(true)
    const game=packet.game
    start=packet.start
    end=packet.end
    tick=game.tick
    playing=packet.speed>0
    if(!ready){
      ready=true
      range.min=start
      range.max=end
      range.disabled=play.disabled=rate.disabled=start===end
    }
    if(!dragging){
      range.value=tick
      position(tick)
    }
    first.disabled=back.disabled=tick<=start
    next.disabled=tick>=end
    const text=playing?'Pause':tick===end?label('Erneut abspielen','Play again'):playText
    if(play.title!==text){
      play.title=text
      play.setAttribute('aria-label',text)
      play.querySelector('path').setAttribute('d',playing?pausePath:playPath)
    }
    show(game,packet.speed)
    if(restart&&tick===start){
      restart=false
      resume()
    }
  }
  function disconnect(){
    finish()
    launch.hidden=error.hidden=true
  }
  return {sync,receive,active:()=>active,disconnect}
}
