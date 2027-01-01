import {gameAudio} from './audio.js'
let sound
import {kernel as k,floatView} from './kernel.js'

const $=id=>document.getElementById(id)

// Sample the same tangent chart as the simulation. The shaded relief is
// informational only, including when a pointer lies between texels.
function relief({id,radius,seed},pose,half){
  const image=document.createElement('canvas'),n=256
  image.width=image.height=n
  const ctx=image.getContext('2d'),prev=new Float64Array(n)
  for(let j=0;j<n;j++){
    let left
    for(let i=0;i<n;i++){
      const x=((i+.5)*2/n-1)*half,z=((j+.5)*2/n-1)*half
      const up=floatView(k.globe_step(id,radius,...pose,Math.atan2(x,z),Math.hypot(x,z)),7)
      const h=k.globe_height(id,radius,seed,...up.slice(0,3))
      const slope=((i?h-left:0)+(j?h-prev[i]:0))*n/(2*half)
      const light=Math.max(12,Math.min(46,27+slope*38))-(h%2<.09?5:0)
      ctx.fillStyle='hsl(146 20% '+light+'%)'
      ctx.fillRect(i,j,1,1)
      prev[i]=left=h
    }
  }
  return image
}

export function openDistrict(config,pose,half,t,watch=null,chooseDestination=null){
  const {id,radius,seed,seat}=config
  const dialog=$('district'),canvas=$('siteMap'),ctx=canvas.getContext('2d')
  const type=$('structure'),angle=$('angle'),status=$('verdict')
  $('districtTitle').textContent=t('Bauplan · Platz ','Site plan · Seat ')+(seat+1)
  $('districtHelp').textContent=2*half+' × '+2*half+' m · '+t(
    'Klick zum Bauen oder Auswählen. Rechtsklick auf Boden zum Gehen (unter 19 m vom Zentrum), auf Baum zum Ernten. Schließen verwirft den Plan.',
    'Click to build or select. Right-click ground to walk (within 19 m of centre) or a tree to gather wood. Closing discards the plan.')
  $('structureLabel').textContent=t('Gebäude','Building')
  $('angleLabel').textContent=t('Drehung (°)','Rotation (°)')
  $('leave').textContent=t('Schließen','Close')
  type.replaceChildren(new Option(t('Wohnhaus','House'),'0'),new Option(t('Flugplatz','Airfield'),'1'))
  angle.value=0
  canvas.setAttribute('aria-label',$('districtTitle').textContent)
  const codes=t(['Bau möglich','Ungültig','Außerhalb der Fläche','Belegt','Zu steil','Zugang versperrt'],
    ['Clear to build','Invalid','Outside site','Occupied','Too steep','Access blocked'])
  const terrain=relief(config,pose,half)
  const invite=$('observe'),log=$('logging'),focus=$('focusCamp'),info=$('timber')
  const labels=t({Walking:'Unterwegs',Travelling:'Zum Fernziel',Stationed:'Ziel erreicht',Recalling:'Zur Siedlung',Departing:'Zum Ortsrand',Exploring:'Erkundung',Homeward:'Rückmarsch',Idle:'Bereit',Outbound:'Zum Baum',Cutting:'Holzfällen',Returning:'Zum Lager',Blocked:'Weg versperrt'},
    {Walking:'Walking',Travelling:'On the move',Stationed:'At destination',Recalling:'Returning to camp',Departing:'Leaving camp',Exploring:'Exploring',Homeward:'Marching back',Idle:'Idle',Outbound:'To tree',Cutting:'Chopping',Returning:'To store',Blocked:'Blocked'})
  log.hidden=$('buildTools').hidden=!!watch
  invite.hidden=log.disabled=true
  invite.textContent=t('Zuschauerlink ↗','Spectator link ↗')
  log.textContent=t('Holz sammeln','Gather wood')
  info.textContent=''
  if(watch)$('districtHelp').textContent=t('Liveansicht · Du schaust zu.','Live view · Spectator mode.')
  let workers=[],selected=0,manual=false,planning=false
  const patrolling=w=>!!w?.patrol&&w.phase!=='Idle'
  const away=w=>!!w?.journey||patrolling(w)
  const picker=$('crew'),stop=$('stopWood')
  picker.replaceChildren()
  picker.setAttribute('aria-label',t('Bürger wählen','Choose citizen'))
  picker.disabled=true
  stop.hidden=true
  function select(index){
    if(!workers[index]||picker.disabled)return
    const switchTrip=away(worker)||away(workers[index])
    manual=true
    selected=index
    worker=workers[index]
    if(!watch)sound.respond('select','villager',1)
    present()
    if(switchTrip&&spatial)view.follow()
  }
  picker.onchange=()=>select(picker.selectedIndex)
  let worker=null,zoom=!!watch,hover=false
  const travel=$('expedition'),recall=$('recall'),notice=$('travelError')
  notice.textContent=''
  travel.hidden=!!watch
  travel.disabled=recall.hidden=true
  travel.textContent=t('Fernziel','Destination')
  recall.textContent=t('Zurückrufen','Recall')
  function journey(destination){
    if(!ready||watch||ws.readyState!==WebSocket.OPEN)return
    planning=true
    present()
    notice.textContent=t('Weg wird geprüft …','Checking route …')
    sound.respond('order','villager',1)
    ws.send(JSON.stringify({id,seat,worker:selected+2,destination}))
  }
  travel.onclick=()=>chooseDestination(worker,n=>journey({land:n}))
  recall.onclick=()=>journey('recall')
  const marching=()=>patrolling(worker)
  const extent=()=>marching()?Math.max(half,105):zoom?19:half
  let surroundings
  for(const [key,sign,label] of [['north',1,t('Nach Norden','North')],['south',-1,t('Nach Süden','South')]]){
    const button=$(key)
    button.textContent=label
    button.disabled=true
    const pole=radius*Math.acos(sign*pose[1])
    button.onclick=()=>patrol(0,sign*(pole<=80?Math.max(19,pole+20):83))
  }
  function setZoom(value){
    zoom=value
    focus.textContent=zoom?t('Übersicht','Overview'):t('Nahansicht','Zoom in')
    hover=false
  }
  setZoom(zoom)
  focus.onclick=()=>{setZoom(!zoom);render()}
  const toggle=$('view3d'),village=$('village'),help=$('cameraHelp')
  let view,spatial=false
  function switchView(value){
    spatial=value
    $('north').hidden=$('south').hidden=!!watch||!value
    dialog.classList.toggle('spatial',value)
    village.hidden=help.hidden=$('followWorker').hidden=$('resetCamera').hidden=!value
    $('districtTitle').textContent=(value?t('Siedlung','Settlement'):t('Bauplan','Site plan'))+t(' · Platz ',' · Seat ')+(seat+1)
    toggle.textContent=value?t('Zum Bauplan','Site plan'):t('3D-Ansicht','3D view')
    toggle.disabled=false
    view?.show(value)
    if(value&&(worker?.journey||marching()))view.follow()
    if(!value&&ready)render()
  }
  $('followWorker').textContent=t('Bürger folgen','Follow worker')
  $('resetCamera').textContent=t('Übersicht','Overview')
  $('followWorker').onclick=()=>{view?.follow();village.focus()}
  $('resetCamera').onclick=()=>{view?.reset();village.focus()}
  help.textContent=t('Ziehen zum Drehen · Mausrad zum Zoomen · G zum Wald · F zum Bürger · Pos1 zur Übersicht',
    'Drag to orbit · Scroll to zoom · G for grove · F to follow · Home to reset')
  if(!watch)help.textContent+=t(' · Rechtsklick auf Baum zum Fällen, auf Boden zum Gehen · Ab 19 m beginnt die Erkundung',' · Right-click trees to chop or ground to walk · Scout from 19 m')
  village.setAttribute('aria-label',help.textContent)
  const objects=[]
  const placed=[]
  let cursor=[0,0],ready=false,pending=null
  function disk(x,z,r,color){
    ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
  }
  function drawPlot({at,yaw,airfield},color){
    ctx.save()
    ctx.translate(...at);ctx.rotate(-yaw)
    const r=airfield?k.airfield_radius():k.housing_radius()
    if(airfield){
      const length=k.runway_dimension(4,0),width=k.runway_dimension(4,1),mid=k.runway_dimension(4,2)
      ctx.fillStyle=color;ctx.fillRect(-length/2,mid-width/2,length,width)
      ctx.setLineDash([3,2]);ctx.strokeStyle='#152a30';ctx.lineWidth=.5
      ctx.beginPath();ctx.moveTo(-length/2,mid);ctx.lineTo(length/2,mid);ctx.stroke()
    }
    disk(0,0,r,color)
    disk(0,-r-1.6,.72,'white')
    ctx.restore()
  }
  function render(){
    const scale=canvas.width/(2*extent())
    ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2)
    if(marching()&&half<105){
      surroundings??=relief(config,pose,105)
      ctx.drawImage(surroundings,-105,-105,210,210)
    }
    ctx.drawImage(terrain,-half,-half,2*half,2*half)
    objects.forEach(([x,z,r],i)=>{
      if(i>=2&&i<2+workers.length)return
      if(i>=12&&worker?.source&&!worker.journey&&!marching()&&worker?.tree===i-12&&worker.phase!=='Idle')disk(x,z,r+.16,'#ffe39d')
      disk(x,z,r,i<2?'#ddd1aa':i<8?'#fbfaf3':i<12?'#edb75c':worker?.stock[i-12]===0?'#87654b':'#152b24')
    })
    if(zoom){
      ctx.font='bold .8px system-ui';ctx.textAlign='center';ctx.fillStyle='#3b382e'
      ctx.fillText(t('Stadtzentrum','Town centre'),-6.5,0)
      ctx.fillText(t('Kaserne','Barracks'),6.5,0)
    }
    if(worker?.walk){
      const [x,z]=worker.walk
      disk(x,z,.58,'#12292c')
      disk(x,z,.44,worker.phase==='Blocked'?'#ff8b67':'#75e4c4')
      disk(x,z,.27,'#12292c')
    }
    for(const [index,member] of workers.entries()){
      const [x,z]=member.at
      if(index===selected)disk(x,z,Math.max(.69,6/scale),'#ffe08e')
      disk(x,z,Math.max(.54,5/scale),'#06212b')
      disk(x,z,Math.max(.35,3.5/scale),member.load?'#ffc458':index===selected?'#58ebff':'#fbfaf3')
    }
    for(const plot of placed)drawPlot(plot,'#efca82')
    if(!ready||pending||planning)return
    if(watch||workers.some(patrolling)||(!hover&&worker?.phase!=='Idle')){
      status.textContent=t('Gebaut ','Built ')+placed.length
      return
    }
    const plot={at:cursor,yaw:angle.valueAsNumber*Math.PI/180,airfield:type.value==='1'}
    const r=plot.airfield?k.airfield_radius():k.housing_radius()
    const occupied=workers.some(({at:[x,z]})=>k.site_overlaps(x-cursor[0],z-cursor[1],r,.35,1)||
      plot.airfield&&k.runway_circle(x-cursor[0],z-cursor[1],plot.yaw,.35,4))
    const code=occupied?3:k.district_check(...plot.at,plot.yaw,+plot.airfield,0)
    if(hover&&Number.isFinite(plot.yaw))drawPlot(plot,code?'#fe806d':'#80ecbe')
    status.textContent=codes[code]+' · '+cursor.map(x=>x.toFixed(2)).join(' / ')+' m · '+t('Gebaut ','Built ')+placed.length
    return code===0?plot:null
  }
  status.textContent=t('Verbinde …','Connecting …')
  dialog.showModal()
  sound??=gameAudio(t)
  sound.activate(!watch)
  $('districtMute').hidden=!!watch
  let muted=false
  function muteLabel(){$('districtMute').textContent=muted?t('Ton an','Unmute'):t('Ton aus','Mute')}
  muteLabel()
  $('districtMute').onclick=()=>{muted=!muted;sound.activate(!muted&&!watch);muteLabel()}
  $('leave').onclick=()=>dialog.close()
  if(!k.district_open(id,radius,seed,seat)){status.textContent=codes[1];return}
  for(let i=0;i<24;i++)objects[i]=[0,1,2].map(j=>k.district_object(i,j))
  render()
  const url=new URL('/district',location.href)
  url.protocol=location.protocol==='https:'?'wss:':'ws:'
  const ws=new WebSocket(url)
  function closeSession(){
    sound.activate(false)
    view?.dispose()
    view=null
    switchView(false)
    ws.close()
  }
  switchView(false)
  toggle.onclick=async()=>{
    if(view){switchView(!spatial);return}
    toggle.disabled=true
    toggle.textContent=t('Lade Modelle …','Loading models …')
    try{
      const {districtView}=await import('./district-view.js')
      if(!dialog.open||dialog.onclose!==closeSession)return
      const next=await districtView(village,config,pose,half,objects,gather,groundOrder,select)
      if(!dialog.open||dialog.onclose!==closeSession){next.dispose();return}
      view=next
      view.update(worker,placed,workers,selected)
      switchView(true)
    }catch(error){
      console.error(error)
      if(dialog.onclose===closeSession){
        switchView(false)
        status.textContent=t('3D-Ansicht nicht verfügbar','3D view unavailable')
      }
    }
  }
  dialog.onclose=closeSession
  const live={...config,live:true}
  ws.onopen=()=>ws.send(JSON.stringify(watch?{watch,config:live}:live))
  function groundOrder(x,z){
    if(watch||!ready||planning||marching()||worker.journey||ws.readyState!==WebSocket.OPEN)return
    if(Math.hypot(x,z)>=19){
      if(workers.some(away)){
        notice.textContent=workers.some(patrolling)?t('Es ist bereits ein Bürger unterwegs.','A citizen is already scouting.'):
          t('Für weitere Reisen „Fernziel“ wählen.','Choose Destination to send another citizen.')
        return
      }
      if(worker.phase!=='Idle'||worker.load){
        notice.textContent=t('Für die Erkundung muss der gewählte Bürger frei und unbeladen sein.','Select an idle, unloaded citizen to scout.')
        return
      }
      return patrol(x,z)
    }
    notice.textContent=''
    hover=false
    sound.respond('order','villager',1)
    ws.send(JSON.stringify({id,seat,worker:selected+2,walk:[x,z]}))
  }
  function patrol(x,z){
    if(workers.some(away)||worker.load||watch||!ready||worker.phase!=='Idle'||ws.readyState!==WebSocket.OPEN)return
    if(Math.hypot(x,z)<19||Math.hypot(x,z)>100){
      info.textContent=t('Wähle ein Ziel 19–100 m vom Zentrum.','Choose a destination 19–100 m from the centre.')
      return
    }
    sound.respond('order','villager',1)
    ws.send(JSON.stringify({id,seat,worker:selected+2,patrol:[x,z]}))
  }
  function gather(tree){
    if(planning||marching()||worker?.journey)return
    if(!ready||watch||ws.readyState!==WebSocket.OPEN)return
    notice.textContent=''
    setZoom(true)
    if(spatial)village.focus()
    sound.respond('order','villager',1)
    ws.send(JSON.stringify({id,seat,worker:selected+2,tree}))
  }
  stop.onclick=()=>gather('stop')
  log.onclick=()=>{
    if(worker.phase==='Blocked'&&worker.walk)return groundOrder(...worker.walk)
    const preferred=[11,10,8,6][selected]
    gather(worker.phase==='Blocked'?worker.tree:worker.stock[preferred]?preferred:worker.stock.findIndex(n=>n>0))
  }
  canvas.oncontextmenu=e=>{
    e.preventDefault()
    if(!ready||watch)return
    move(e)
    const tree=objects.slice(12).findIndex(([x,z,r])=>Math.hypot(x-cursor[0],z-cursor[1])<=r)
    if(tree<0)groundOrder(...cursor)
    else if(worker.stock[tree])gather(tree)
  }
  ws.onclose=()=>{
    if(dialog.open&&dialog.onclose===closeSession){
      sound.activate(false)
      ready=false;log.disabled=invite.hidden=true
      if(spatial)switchView(false)
      status.textContent=t('Verbindung beendet. Plan neu öffnen.','Disconnected. Reopen the plan.')
    }
  }
  function present(){
    view?.update(worker,placed,workers,selected)
    const busy=workers.some(away)
    picker.disabled=planning
    workers.forEach((w,i)=>{
      if(!picker.options[i])picker.add(new Option('',String(i)))
      const title=t('Bürger ','Citizen ')+(i+1)+' · '+labels[w.phase]
      if(picker.options[i].text!==title)picker.options[i].text=title
    })
    picker.selectedIndex=selected
    travel.disabled=workers.some(patrolling)||worker.load>0||worker.phase!=='Idle'&&!worker.journey
    recall.hidden=!!watch||!worker.journey
    recall.disabled=worker.phase==='Recalling'
    $('north').disabled=$('south').disabled=planning||busy||worker.load>0||worker.phase!=='Idle'
    $('buildTools').hidden=!!watch||workers.some(patrolling)
    stop.hidden=!!watch||!worker.load&&!['Walking','Outbound','Cutting','Returning','Blocked'].includes(worker.phase)
    stop.disabled=planning
    stop.textContent=worker.walk?t('Anhalten','Halt'):worker.load?t('Abliefern und stoppen','Deliver and stop'):t('Arbeit stoppen','Stop work')
    log.disabled=planning||!['Idle','Blocked'].includes(worker.phase)||!worker.walk&&!worker.stock.some(Boolean)
    log.textContent=worker.phase==='Blocked'?t('Erneut versuchen','Retry'):t('Holz sammeln','Gather wood')
    info.dataset.citizen=selected+1
    info.dataset.tick=worker.tick
    info.dataset.phase=worker.phase
    info.dataset.tree=worker.tree
    info.dataset.wood=worker.wood
    info.dataset.load=worker.load
    info.textContent=labels[worker.phase]+(worker.patrol?'':t(' · Ladung ',' · Load ')+worker.load+
      t(' · Holz im Lager ',' · Wood stored ')+worker.wood)+
      (worker.patrol?' · '+Math.abs(worker.patrol.latitude).toFixed(3)+'° '+(worker.patrol.latitude<0?'S':'N')+
        (worker.patrol.stopped?t(' · Weg versperrt',' · Path blocked'):''):
        worker.walk?t(' · Ziel ',' · Goal ')+worker.walk.map(v=>v.toFixed(2)).join(' / ')+' m':
        worker.phase==='Idle'||!worker.source?'':t(' · Baum ',' · Tree ')+worker.stock[worker.tree])+
      t(' · Sektor ',' · Sector ')+worker.location.sector.join('/')
    if(worker.journey)info.textContent=labels[worker.phase]+' · '+worker.journey.remaining.toFixed(1)+
      t(' m verbleibend · ',' m remaining · ')+worker.journey.travelled.toFixed(1)+t(' m gelaufen · Sektor ',' m walked · Sector ')+worker.location.sector.join('/')
    if(worker.journey||marching())info.textContent+=t(' · Holz im Lager ',' · Wood stored ')+worker.wood
    if(!spatial)render()
  }
  ws.onmessage=({data})=>{
    if(!dialog.open||dialog.onclose!==closeSession)return
    const packet=JSON.parse(data)
    if(packet.invite){
      const link=new URL(location.href)
      link.hash='watch='+packet.invite+'-'+seat
      invite.href=link;invite.hidden=false
      return
    }
    if(packet.planning){
      notice.textContent=t('Weg wird gesucht · Neues Ziel möglich …','Finding route · You can change destination …')
      planning=true
      present()
      return
    }
    if(packet.worker){
      const wasMarching=marching()
      const wasAway=!!worker?.journey
      const next=packet.workers??[packet.worker]
      // A new observer follows the departure until they choose their own view.
      const scout=next.findIndex(away)
      if(scout>=0&&watch&&!manual&&!away(next[selected]))selected=scout
      if(worker&&!watch){
        if(packet.worker.wood>worker.wood||packet.plots.length>placed.length)sound.effect('complete')
        if(next.some((w,i)=>w.phase==='Cutting'&&workers[i]?.phase!=='Cutting'))sound.effect('wood')
      }
      planning=!!packet.campUpdate&&!watch
      workers=next
      worker=next[selected]
      ready=true
      placed.splice(0,placed.length,...packet.plots)
      present()
      if((!wasMarching&&marching()||!wasAway&&worker.journey)&&spatial)view.follow()
      if(!planning&&(!wasAway&&worker.journey||notice.textContent.endsWith('…')))notice.textContent=''
      return
    }
    if(packet.rejected){notice.textContent=status.textContent=t('Auftrag abgelehnt','Order declined');return}
    if(!pending)return
    if(packet===0&&k.district_check(...pending.at,pending.yaw,+pending.airfield,1)!==0){
      ready=false;ws.close();return
    }
    pending=null
    if(packet!==0)status.textContent=codes[packet]
  }
  function submit(){
    const plot=render()
    if(!plot||ws.readyState!==WebSocket.OPEN)return
    pending=plot
    status.textContent=t('Server prüft …','Checking with server …')
    ws.send(JSON.stringify(plot))
  }
  function move(e){
    hover=true
    const rect=canvas.getBoundingClientRect()
    cursor=[(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height].map(v=>(v*2-1)*extent())
    render()
  }
  canvas.onpointerleave=()=>{hover=false;render()}
  canvas.onpointermove=move
  canvas.onclick=e=>{
    move(e)
    const i=workers.findIndex(w=>Math.hypot(w.at[0]-cursor[0],w.at[1]-cursor[1])<.62)
    if(i>=0)select(i)
    else submit()
  }
  canvas.onkeydown=e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(delta){hover=true;cursor=cursor.map((v,i)=>Math.min(extent(),Math.max(-extent(),v+delta[i]*(e.shiftKey ? .1 : 1))));render()}
    else if(e.key==='Enter')submit()
    else return
    e.preventDefault()
  }
  type.onchange=angle.oninput=render
}
