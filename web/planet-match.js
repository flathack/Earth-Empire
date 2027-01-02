import {worldLimits} from './epochs.js'
import {globeProfile} from './globe-profile.js'
import {globeChart,transport} from './globe-minimap.js'
import {globeHud} from './globe-hud.js'
import {gameKey} from './controls.js'
import {soloCheats} from './solo-cheats.js'
import {portrait} from './portraits.js'
import {exploration,tacticalMask} from './globe-vision.js'
import {boardingPanel} from './boarding.js'
import {roster} from './infantry.js'
import {archery} from './archery.js'
import {cavalry} from './stable.js'
import {siege} from './siege.js'
import {commandArt} from './action-art.js'
import {researchArt} from './research-art.js'
import {productionOrder} from './production.js'
import {epochs} from './epochs.js'
import {planetRadii,readSession,writeSession,clearSession} from './planet-sessions.js'
import {globeStart,loadGlobe} from './globe-scenario.js'
import {constructionSites} from './globe-sites.js'
import {mobile,convertible,siteTypes,wonderKinds,spells} from './globe-kinds.js'
import {wonders} from './wonders.js'
import {groupKeys,groupSlots} from './planet-groups.js'
import {Vector3} from 'three'
import {kernel,floatView} from './kernel.js'

const $=id=>document.getElementById(id)
const vec=a=>new Vector3(...a)
// Invitations describe the globe protocol. The dedicated server owns the match.
function matchUrl(){
  const url=new URL(location.href)
  url.searchParams.set('mapShape','globe')
  url.searchParams.set('mapShapeVersion',kernel.map_shape_version())
  return url
}
const deposits={Tree:'#86bc85',Gold:'#ffd034',Iron:'#d98452',Stone:'#bec5cb',Berries:'#ed76a2'}
// Halls train troops and use the wide symbol on the map.
const halls=['Barracks','Archery','Stable','Workshop']
const hall=e=>halls.includes(e?.kind)
export function setupMatch({placement,bindings,software,solo,t,names,joinKey,matchRoom,hosting,contacts,showVision,sky,land,onPan,view,focus}){
  const hud=globeHud(t)
  const epochName=i=>t(epochs[i].de,epochs[i].en)
  $('ageLabel').textContent=t('Kugelpartie · Startepoche','Globe match · Starting age')
  $('profileLabel').textContent=t('Epochenprofil','Age profile')
  const profile=$('startProfile'),age=$('startAge')
  globeProfile(profile,age,t)
  const params=new URLSearchParams(location.search)
  if(params.get('profile')==='EE'){
    profile.value='EE'
    profile.onchange()
  }
  const first=params.get('startEpoch')
  const validAge=Array.from(age.options).some(option=>option.value===first)
  age.value=validAge?first:age.options[age.length-1].value
  const kinds={
    Granary:t('Kornspeicher','Granary'),Farm:t('Feld','Farm'),House:t('Wohnhaus','House'),Barracks:t('Kaserne','Barracks'),Archery:t('Bogenschießplatz','Archery Range'),Stable:t('Stall','Stable'),Hospital:'Hospital',University:t('Universität','University'),Temple:t('Tempel','Temple'),Workshop:t('Belagerungswerkstatt','Siege Workshop'),Gold:'Gold',Iron:t('Eisen','Iron'),Stone:t('Stein','Stone'),Berries:t('Beeren','Berries'),
    Villager:t('Bürger','Villager'),Soldier:t('Soldat','Soldier'),Priest:t('Priester','Priest'),Prophet:t('Prophet','Prophet'),
    ...Object.fromEntries(Object.entries(wonderKinds).map(([kind,type])=>[kind,t(wonders[type][2],wonders[type][3])])),
    TownCentre:t('Stadtzentrum','Town centre'),Launchpad:t('Startrampe','Launchpad'),
    Tree:t('Baum','Tree'),Mineral:t('Erz','Ore')
  }
  const lunarKinds={...kinds,Tree:t('Holzpalette','Lumber pallet'),Berries:t('Nahrungskisten','Ration cases')}
  const lunarOrders={Tree:t('Holz abholen','Collect lumber'),Berries:t('Nahrung abholen','Collect rations')}
  const lunarDeposits={...deposits,Tree:'#edb765',Berries:'#86bc85',Mineral:'#beaf9c'}
  $('duel').textContent=t('Kugelpartie · 2 Spieler','Globe match · 2 players')
  $('duel').onclick=()=>{
    if(!$('seed').reportValidity())return
    const radius=+$('radius').value
    const stock=params.get('stock'),speed=Number(params.get('speed'))
    const setup=['river','deathmatch'].includes(stock)?
      {deathmatch:stock==='deathmatch',speed:solo&&[0.5,2].includes(speed)?speed:1}:undefined
    const limit=Number(params.get('worldLimit'))
    const last=Number(params.get('endEpoch'))
    const end_epoch=Number.isInteger(last)&&last>=+age.value&&last<=age.length?last:age.length
    const morale_mode=['standard','tournament'].includes(params.get('moraleMode'))?params.get('moraleMode'):'scenario'
    const required=Number(params.get('wonderTarget')),hold=Number(params.get('wonderSeconds'))
    const rule=required>=1&&required<=6&&Number.isInteger(required)?{required,seconds:[60,180,300,600].includes(hold)?hold:300}:undefined
    connect({setup,end_epoch,morale_mode,wonders:rule,world_limit:worldLimits.includes(limit)?limit:undefined,seed:+$('seed').value,epoch:+age.value,profile:profile.value,
      radius:planetRadii.includes(radius)?radius:2048,...(solo?{solo:true}:{})})
  }
  $('duel').disabled=false
  // The map editor keeps its layout in this browser. The server checks it again.
  const layout=params.has('scenario')
  const editor='/editor.html?shape=globe&lang='+document.documentElement.lang
  if(layout&&solo){
    let draft
    try{draft=loadGlobe()}catch{}
    if(draft)connect(globeStart(draft))
    else location.replace(editor)
  }else if(hosting&&validAge)$('duel').click()
  else if(joinKey)connect({join:joinKey})
  else if(matchRoom){
    const saved=readSession(matchRoom)
    if(saved)connect({room:saved.room,token:saved.token})
  }

  function connect(open){
    for(const node of document.querySelectorAll('form,aside>section,nav,#lang'))node.hidden=true
    $('match').hidden=false
    $('title').textContent=t('Kugelpartie','Globe match')
    $('intro').textContent=t('Bei Trennung neu laden.','Reload to reconnect.')
    const copy=$('copy-invite'),manual=$('manual-invite'),invite=$('invite')
    function clearInvitation(){
      invite.removeAttribute('href')
      invite.hidden=copy.hidden=manual.hidden=true
      manual.value=''
    }
    clearInvitation()
    copy.textContent=t('Link kopieren','Copy link')
    manual.setAttribute('aria-label',t('Einladungslink','Invitation link'))
    copy.onclick=async()=>{
      const link=invite.href
      try{
        await navigator.clipboard.writeText(link)
        if(invite.href===link)copy.textContent=t('Kopiert','Copied')
      }catch{
        if(invite.href!==link)return
        manual.hidden=false
        manual.value=link
        manual.select()
        $('status').textContent=t('Markierten Link kopieren und innerhalb von fünf Minuten teilen.',
          'Copy the selected link and share it within five minutes.')
      }
    }
    $('matchHome').textContent=t('Hauptmenü','Main menu')
    $('matchHome').href='/?lang='+document.documentElement.lang
    $('exitMatch').textContent=layout?t('Zum Karteneditor','Map editor'):t('Partie verlassen','Leave match')
    $('exitMatch').href=layout?editor:location.pathname+location.search
    $('status').textContent=t('Verbinden …','Connecting …')
    $('execute').textContent=t('Befehl','Order')
    $('saveMatch').textContent=t('Speichern','Save')
    $('reconnectMatch').textContent=t('Neu verbinden','Reconnect')
    $('reconnectMatch').hidden=true
    $('notice').textContent=''
    $('orbit').replaceChildren()
    names.forEach((name,i)=>$('orbit').add(new Option(name,i)))
    const socket=new WebSocket('/planet-match')
    const send=cmd=>{if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify(cmd))}
    const showCheats=soloCheats(kind=>send({Cheat:kind}))
    $('resign').textContent=t('Aufgeben','Resign')
    $('resign').onclick=()=>{if(confirm(t('Partie aufgeben?', 'Resign this match?')))send('Resign')}
    $('saveMatch').onclick=()=>send({Save:true})
    let activeRoom=open.room??null,activeToken=open.token??null
    $('exitMatch').onclick=()=>{
      if(activeRoom&&!finished&&!confirm(t(
        'Zugang zu dieser Partie löschen? Wenn du später weiterspielen willst, wähle „Hauptmenü“.',
        'Delete access to this match? Choose “Main menu” to resume later.')))return false
      clearSession(activeRoom)
    }
    $('reconnectMatch').onclick=()=>{
      if(activeRoom&&activeToken)connect({room:activeRoom,token:activeToken})
    }
    socket.onopen=()=>send({v:1,...open})
    const canvas=$('localMap'),ctx=canvas.getContext('2d',{willReadFrequently:software})
    const seconds=ticks=>ticks*(config.tickMs??100)/1000
    // All players share one sun. The first town starts in the morning.
    let morning
    function sunrise(){
      const seats=2,{id,radius}=config.bodies[0]
      const camps=config.landscape?kernel.globe_match_camps:kernel.globe_camps
      const ptr=camps(id,radius,config.seed,seats)
      if(!ptr)return {}
      const rows=floatView(ptr,seats*175)
      let x=0,y=0,z=0
      for(let i=0;i<seats;i++){x+=rows[i*175]*(i?1:2);y+=rows[i*175+1]*(i?1:2);z+=rows[i*175+2]*(i?1:2)}
      return {longitude:Math.atan2(z,x),south:y<0}
    }
    let config,frame,body,centre,north,selected,signature,ground,finished
    let labels=kinds,resources=deposits,sites=[]
    const remember=exploration(),shade=tacticalMask(software)
    let chartBody,scale,project,unproject,rim,span=80,follow=true,panned
    const mapScale=$('mapScale')
    const mapPoint=ev=>{
      // CSS zoom and borders must not change the surface targeted by a click.
      const box=canvas.getBoundingClientRect()
      return [((ev.clientX-box.left)*canvas.offsetWidth/box.width-canvas.clientLeft)*600/canvas.clientWidth,
        ((ev.clientY-box.top)*canvas.offsetHeight/box.height-canvas.clientTop)*600/canvas.clientHeight]
    }
    const headingAt=up=>transport(centre,north,vec(up)).toArray()
    // Resample terrain once the user finishes panning, not on every animation frame.
    onPan(()=>{
      if(!body||finished)return
      follow=false
      clearTimeout(panned)
      panned=setTimeout(()=>{
        if(finished||socket.readyState!==WebSocket.OPEN)return
        const {up,north}=view()
        chart(up,north)
        render()
      },90)
    })
    function centreOn(e,align=true,metres){
      clearTimeout(panned)
      const same=chartBody===body.id
      const up=vec(e.up).normalize()
      const pose=same&&view()
      const heading=pose?transport(pose.up,pose.north,up):vec(e.forward).projectOnPlane(up).normalize()
      if(!same)span=80
      chartBody=body.id
      follow=true
      if(align)focus(body,config.seed,e.up,heading.toArray(),metres??(pose&&pose.metres<200?pose.metres:80))
      chart(up,heading)
    }
    function chart(up,heading){
      centre=up
      north=heading
      ;({scale,project,unproject,rim}=globeChart(centre,north,body.radius,span))
      mapScale.textContent=span<1000?Math.round(span)+' m':+(span/1000).toFixed(1)+' km'
      mapScale.title=mapScale.ariaLabel=t('Kartenbreite · Klicken für Planet oder Nahansicht · Mausrad zum Zoomen',
        'Map width · Click for planet or local view · Scroll to zoom')+' · '+mapScale.textContent
      canvas.title=mapScale.title
      for(let y=0;y<600;y+=6)for(let x=0;x<600;x+=6){
        const point=unproject(x+3,y+3)
        const h=point&&kernel.globe_height(body.id,body.radius,config.seed,...point)
        ctx.fillStyle=!point?'#061118':h<=0?'#184960':body.id===1?'#434858':'#28473d'
        ctx.fillRect(x,y,6,6)
      }
      ground=ctx.getImageData(0,0,600,600)
    }
    function resizeChart(width){
      if(!body||finished)return
      const next=Math.max(80,Math.min(width,2*Math.PI*body.radius))
      if(next===span)return
      span=next
      chart(centre.clone(),north)
      render()
    }
    mapScale.onclick=()=>resizeChart(span===80?Infinity:80)
    canvas.onwheel=ev=>{
      ev.preventDefault()
      if(ev.deltaY)resizeChart(span*(ev.deltaY>0?2:.5))
    }
    const own=()=>frame.entities.filter(e=>e.owner===config.seat)
    const current=()=>own().find(e=>e.id===selected)
    const extra=new Set(),squad=$('squad')
    const idle=$('idle')
    const available=row=>row.kind==='Villager'&&row.order==='Idle'
    idle.ariaKeyShortcuts='.'
    idle.onclick=event=>selectIdle(event.shiftKey)
    function selectIdle(extend){
      if(!frame||finished||idle.disabled)return
      const add=extend&&config.formationLimit&&mobile(current())
      if(add&&extra.size+1>=config.formationLimit){
        $('notice').textContent=t('Gruppenlimit erreicht.','Group limit reached.')
        return
      }
      const units=own()
      let next=0
      for(const row of units){
        if(!available(row)||add&&(row.id===selected||extra.has(row.id)))continue
        next=kernel.next_idle_citizen(selected??0,next,row.id,false)
      }
      if(!next){
        $('notice').textContent=t('Alle untätigen Bürger sind ausgewählt.','All idle villagers are selected.')
        return
      }
      const row=units.find(unit=>unit.id===next)
      $('notice').textContent=''
      selectEntity(row,true,add)
    }
    const forms={Line:t('Linie','Line'),Wedge:t('Keil','Wedge'),Box:t('Block','Box')}
    let formation='Line'
    const groups=$('groups'),assign=document.createElement('button')
    let bank,slots=[],assigning=false
    const buttons=Array.from(groupKeys,(_,i)=>{
      const button=document.createElement('button')
      button.onclick=event=>useSlot(i,assigning||event.shiftKey||!slots[i])
      return button
    })
    assign.textContent=t('Belegen','Assign')
    assign.title=t('Umschalt + 1–9, 0 zum Speichern','Shift + 1–9, 0 to save')
    assign.onclick=()=>{assigning=!assigning;paintSlots()}
    groups.ariaLabel=t('Einheitengruppen','Unit groups')
    groups.replaceChildren(...buttons,assign)
    function paintSlots(){
      const canSave=mobile(current())
      groups.hidden=!config.formationLimit||(!canSave&&!slots.some(Boolean))
      assign.disabled=!canSave
      assign.ariaPressed=String(assigning)
      buttons.forEach((button,i)=>{
        const ids=slots[i]?.ids,n=groupKeys[i]
        button.dataset.count=ids?.length??0
        button.textContent=ids?n+'·'+ids.length:String(n)
        button.disabled=assigning?!canSave:!ids&&!canSave
        button.ariaPressed=String(!!ids&&ids[0]===selected&&ids.length===extra.size+1&&ids.slice(1).every(id=>extra.has(id)))
        button.title=button.ariaLabel=t('Gruppe ','Group ')+n+(assigning||!ids?
          t(' · Auswahl speichern',' · Save selection'):
          t(' · Aufrufen, erneut zum Zentrieren',' · Recall, again to centre'))+' · '+assign.title
      })
    }
    function useSlot(i,save){
      const slot=slots[i]
      if(save){
        if(!mobile(current()))return
        slots[i]={ids:[selected,...extra],formation}
        bank.persist()
        assigning=false
        paintSlots()
        $('notice').textContent=t('Gruppe '+groupKeys[i]+' gespeichert.','Group '+groupKeys[i]+' saved.')
      }else if(slot){
        const align=buttons[i].ariaPressed==='true'
        watching=null
        selected=slot.ids[0]
        extra.clear()
        for(const id of slot.ids.slice(1))extra.add(id)
        formation=slot.formation
        $('unit').value=selected
        $('notice').textContent=''
        centreOn(current(),align)
        choices()
        render()
      }
    }
    function selectBox(rows,commit,add=false){
      const ids=new Set(rows.map(row=>row.id))
      if(add&&mobile(current())){
        ids.add(selected)
        for(const id of extra)ids.add(id)
      }
      const units=own().filter(row=>ids.has(row.id)).filter(row=>row.owner===config.seat&&mobile(row)).sort((a,b)=>a.id-b.id)
      if(!commit)return {units:units.slice(0,config.formationLimit),total:units.length}
      if(finished||!units.length)return
      watching=null
      selected=units[0].id
      extra.clear()
      for(const row of units.slice(1,config.formationLimit))extra.add(row.id)
      $('unit').value=selected
      $('notice').textContent=units.length>config.formationLimit?
        t('Gruppenlimit erreicht.','Group limit reached.'):''
      if(picking)aimRally(false)
      centreOn(units[0],false)
      choices()
      render()
    }
    function groupSelection(row){
      if(!config.formationLimit||!mobile(row)||!mobile(current()))return
      if(row.id===selected){
        if(!extra.size)return
        selected=extra.values().next().value
        extra.delete(selected)
        $('unit').value=selected
      }else if(!extra.delete(row.id)){
        if(extra.size+1>=config.formationLimit){
          $('notice').textContent=t('Gruppenlimit erreicht.','Group limit reached.')
          return
        }
        extra.add(row.id)
      }
      $('notice').textContent=''
      choices()
      render()
    }
    function clearGroup(){
      extra.clear()
      choices()
      render()
    }
    squad.onclick=()=>{
      if(extra.size)return clearGroup()
      const e=current()
      if(!mobile(e))return
      const origin=vec(e.up)
      const nearby=own().filter(row=>row.kind===e.kind&&row.troop===e.troop&&row.id!==selected)
        .map(row=>({id:row.id,d:vec(row.up).distanceTo(origin)*body.radius}))
        .filter(row=>row.d<=30).sort((a,b)=>a.d-b.d||a.id-b.id)
      for(const row of nearby.slice(0,config.formationLimit-1))extra.add(row.id)
      $('notice').textContent=extra.size?'':t('Keine weiteren Einheiten dieses Typs im Umkreis von 30 m.','No other units of this type within 30 m.')
      choices()
      render()
    }
    const trainingHint=t('Symbol anklicken, um die Einheit auszubilden.','Click an icon to train the unit.')
    const materials={food:t('Nahrung','food'),iron:kinds.Iron,wood:t('Holz','wood'),gold:'Gold',stone:kinds.Stone}
    const art=kind=>commandArt(kind.toLowerCase(),kind==='Soldier'?'spearman':kind.toLowerCase())
    const boarding=boardingPanel({panel:$('boarding'),execute:$('execute'),t,kinds,materials,art})
    const stop=$('stopUnits')
    stop.style.setProperty('--art',commandArt('stop'))
    const stopKey=bindings.stop.replace(/^Key/,'')
    stop.setAttribute('aria-keyshortcuts',stopKey)
    stop.title=stop.ariaLabel=t('Anhalten','Stop')+' ('+stopKey+')'+t(' · Beendet auch laufende Bauaufträge',' · Also cancels construction')
    stop.onclick=()=>{
      if(!config?.canStop||!mobile(current())||finished||stop.disabled)return
      $('notice').textContent=''
      send({Stop:{unit_ids:[selected,...extra],body_id:body.id}})
      if(!extra.size){
        $('action').value='move'
        updateBoarding()
      }
    }
    const cargo=$('cargo'),depot=$('depot'),deliver=$('deliver')
    depot.ariaLabel=t('Ablieferungsort','Delivery destination')
    deliver.textContent=t('Abliefern','Deliver')
    deliver.title=t('Einmal abliefern und dort warten','Deliver once and wait there')
    let depotKey
    const loaded=units=>units.filter(row=>row.kind==='Villager'&&row.carry>0&&
      (row.id===selected||extra.has(row.id)))
    function showCargo(units){
      const workers=loaded(units)
      cargo.hidden=!config.canStop||!workers.length
      if(cargo.hidden)return
      const amounts=new Map()
      for(const row of workers)amounts.set(row.material,(amounts.get(row.material)??0)+row.carry)
      const summary=t('Ladung · ','Cargo · ')+[...amounts].map(([key,n])=>n+' '+materials[key]).join(' + ')
      if($('cargoSummary').textContent!==summary)$('cargoSummary').textContent=summary
      const towns=units.filter(row=>row.kind==='TownCentre')
      const key=body.id+':'+towns.map(row=>row.id).join(',')
      if(key!==depotKey){
        const previous=depot.value
        depotKey=key
        depot.replaceChildren(new Option(towns.length?t('Nächste erreichbare','Nearest reachable'):
          t('Kein Stadtzentrum','No town centre'),''),...towns.map(row=>new Option(kinds.TownCentre+' · '+row.id,row.id)))
        if(towns.some(row=>String(row.id)===previous))depot.value=previous
        depot.disabled=deliver.disabled=!towns.length
      }
    }
    deliver.onclick=()=>{
      if(finished||cargo.hidden||deliver.disabled)return
      const unit_ids=loaded(own()).map(row=>row.id)
      if(!unit_ids.length)return
      $('notice').textContent=''
      send({Deliver:{unit_ids,body_id:body.id,depot_id:depot.value?Number(depot.value):null}})
      if(!extra.size){
        $('action').value='move'
        updateBoarding()
      }
    }
    const cancelBuild=$('cancelBuild')
    cancelBuild.textContent=t('Bau abbrechen','Cancel construction')
    cancelBuild.onclick=()=>{
      const worker=current(),job=worker?.order?.FoundBuilding
      if(!worker?.construction||!job||extra.size||finished)return
      send({CancelBuilding:{builder_id:worker.id,kind:job.kind,seen_tick:frame.tick}})
    }
    function construction(worker){
      const job=worker?.order?.FoundBuilding,quote=worker?.construction
      $('construction').hidden=!job||!quote||!!extra.size
      if($('construction').hidden)return
      const {total,refund}=quote,done=total-(quote.remaining??job.ticks_left)
      $('buildProgress').max=total
      $('buildProgress').value=done
      $('buildName').textContent=kinds[job.kind]+' · '+Math.floor(100*done/total)+' %'
      const amounts=Object.entries(refund).filter(([,n])=>n).map(([id,n])=>n+' '+materials[id])
      $('buildRefund').textContent=t('Bei Abbruch · ','Cancel to recover · ')+(amounts.join(' + ')||'0')
    }
    let pendingSite
    const rotateHint=t('Komma und Punkt zum Drehen · Linksklick zum Bauen · Esc zum Abbrechen',
      'Comma and period to rotate · Left-click to build · Esc to cancel')
    function updateBoarding(){
      const action=$('action'),job=current()?.order?.FoundBuilding
      if(pendingSite&&job&&pendingSite.builder_id===selected&&job.kind===pendingSite.kind&&
        vec(job.target_up).distanceToSquared(vec(pendingSite.target_up))<1e-18){
        if(action.value===job.kind)action.value='move'
        pendingSite=null
      }
      const placing=!finished&&!extra.size&&current()?.kind==='Villager'&&!!siteTypes[action.value]
      placement.select(placing?action.value:null,body,frame.player,selected)
      const reach=String(config.plotReach)
      const fieldHint=t('Feld bis '+reach.replace('.',',')+' m vom eigenen Kornspeicher platzieren. Ein Bürger je Feld.',
        'Place within '+reach+' m of your granary. One villager per field.')
      if(placing)$('tip').textContent=action.value==='Farm'?fieldHint:rotateHint
      else if([rotateHint,fieldHint].includes($('tip').textContent))$('tip').textContent=t('Rechtsklick zum Gehen, Sammeln oder Angreifen.','Right-click to move, gather or attack.')
      hud.markAction()
      const active=$('action').value.startsWith('fly')&&mobile(current())&&config.boarding
      if(active)boarding.sync(current(),own(),config.boarding,frame.player.stock)
      else{
        boarding.reset()
        $('execute').disabled=!$('action').length
      }
      $('tip').hidden=!!active
    }
    $('action').onchange=()=>{
      if(extra.size)formation=$('action').value
      updateBoarding()
      if(frame)sermonHint(current())
    }
    const recruits=$('recruits'),jobs=$('jobs'),panel=$('training')
    const rally=$('rally'),clearRally=$('clearRally')
    rally.ariaPressed='false'
    let picking
    const prompt=t('Auf Karte oder Globus klicken · Esc zum Abbrechen.','Click the map or globe · Esc to cancel.')
    function aimRally(active){
      picking=active?selected:null
      rally.ariaPressed=String(active)
      describe()
    }
    function placeRally(target_up){
      $('notice').textContent=''
      send({SetRally:{building_id:selected,body_id:body.id,target_up}})
      aimRally(false)
    }
    const facilities=$('facilities')
    facilities.ariaLabel=t('Eigene Gebäude','Own buildings')
    const shortcuts=new Map()
    // All wonders share one button.
    const facilityOf=e=>wonderKinds[e?.kind]?'Wonder':e?.kind
    for(const [kind,key,image] of [
      ['TownCentre','H',portrait('town')],
      ['Granary','G',portrait('granary')],
      ['Farm','J',portrait('farm')],
      ['House','U',portrait('house')],
      ['Barracks','B',portrait('barracks')],
      ['Archery','R',portrait('archery')],
      ['Stable','T',portrait('stable')],
      ['Hospital','O',portrait('hospital')],
      ['Workshop','X',portrait('siege')],
      ['University','I',portrait('university')],
      ['Temple','C',portrait('temple')],
      ['Wonder','Y',portrait('babel')],
      ['Launchpad','L',"url('/launchpad.svg') center / contain no-repeat"]
    ]){
      const button=document.createElement('button'),badge=document.createElement('span')
      button.style.setProperty('--art',image)
      button.dataset.facility=kind
      button.setAttribute('aria-keyshortcuts',key)
      button.append(badge)
      button.hidden=true
      button.onclick=()=>{
        if(finished||button.hidden)return
        const rows=own().filter(e=>facilityOf(e)===kind).sort((a,b)=>a.id-b.id)
        if(!rows.length)return
        const index=rows.findIndex(e=>e.id===selected)
        assigning=false
        if(picking)aimRally(false)
        $('notice').textContent=''
        selectEntity(rows[(index+1)%rows.length])
      }
      shortcuts.set('Key'+key,{button,badge,kind,key})
    }
    facilities.replaceChildren(...Array.from(shortcuts.values(),item=>item.button))
    function updateFacilities(units){
      for(const {button,badge,kind,key} of shortcuts.values()){
        const count=units.filter(row=>facilityOf(row)===kind).length
        button.hidden=!count
        badge.textContent=count
        button.title=button.ariaLabel=(kinds[kind]??t('Weltwunder','Wonders'))+' · '+count+' · '+t('Durchschalten','Cycle')+' ('+key+')'
      }
    }
    const escape=event=>{
      if(!frame||finished||event.repeat||event.ctrlKey||event.metaKey||event.altKey)return
      if(event.target.matches?.('input,textarea,[contenteditable=true]')||document.querySelector('dialog[open]'))return
      if(event.defaultPrevented)return
      if(placement.rotate(event.code)){
        event.preventDefault()
        return
      }
      const code=gameKey(event)
      // Calamities come before the building keys while one prophet is ready.
      const spell=current()?.kind==='Prophet'&&!extra.size&&code&&Object.keys(spells).find(key=>bindings[spells[key].art]===code)
      if(spell){
        event.preventDefault()
        return $('buildShortcuts').querySelector('[data-build=cast-'+spell+']')?.click()
      }
      if(code===bindings.town){
        event.preventDefault()
        return shortcuts.get('KeyH').button.click()
      }
      if(code===bindings.stop&&!stop.hidden){
        event.preventDefault()
        return stop.click()
      }
      if(code===bindings.formation&&extra.size){
        event.preventDefault()
        $('action').focus()
        $('action').showPicker?.()
        return
      }
      if(code===bindings.trainVillager&&!panel.hidden)return recruits.querySelector('[data-train=Villager]:not([hidden])')?.click()
      if(code===bindings.advanceAge&&!$('nextAge').hidden)return $('advance').click()
      if(code===bindings.cancelJob&&!panel.hidden)return jobs.querySelector('button')?.click()
      if(code===bindings.abandon&&!$('construction').hidden)return cancelBuild.click()
      const shortcut=shortcuts.get(event.code)
      if(shortcut&&!shortcut.button.hidden&&!event.shiftKey&&event.target.tagName!=='SELECT'){
        event.preventDefault()
        return shortcut.button.click()
      }
      if(event.code==='Period'&&event.target.tagName!=='SELECT'){
        event.preventDefault()
        return selectIdle(event.shiftKey)
      }
      if(config.formationLimit&&/^(Digit|Numpad)[0-9]$/.test(event.code)){
        event.preventDefault()
        return useSlot(groupKeys.indexOf(event.code.at(-1)),event.shiftKey||assigning)
      }
      if(event.key!=='Escape')return
      if(assigning){assigning=false;paintSlots();return}
      if(picking)aimRally(false)
      else if(extra.size)clearGroup()
      else if(mobile(current())){$('action').value='move';updateBoarding()}
    }
    document.addEventListener('keydown',escape)
    rally.onclick=()=>aimRally(!picking)
    clearRally.onclick=()=>placeRally(null)
    for(const [button,kind,label] of [[rally,'rally',t('Sammelpunkt setzen','Set rally point')],
      [clearRally,'cancel',t('Sammelpunkt löschen','Clear rally point')]]){
      button.style.setProperty('--art',commandArt(kind))
      button.ariaLabel=label
      button.onfocus=button.onblur=event=>describe(event)
    }
    const fields=e=>t('Felder · ','Fields · ')+e.plots+'/8'
    const points=n=>n+t(' TP',' HP')
    const power=kind=>{
      switch(kind){
        case 'Babel':if(frame.sermon)return t('Jede Bekehrung eines Soldaten gewinnt bis zu zwei Nachbarn im Umkreis von 3 m.',
          'Each converted soldier brings up to two neighbours within 3 m along.')
          break
        case 'Zeus':return t('Alle eigenen Einheiten erholen sich: +','All your units recover: +')+points(1)+' / '+seconds(10)+' s.'
        case 'Alexandria':return t('Deckt alle gegnerischen Gebäude auf jeder Welt auf.','Reveals every enemy building on every world.')
        case 'Pharos':return t('Überblickt das Umland bis 48 m.','Watches over its surroundings up to 48 m.')
        case 'Colosseum':return t('Verschiebt einen Teil des Bevölkerungslimits zu deinen Gunsten.','Shifts part of the population limit in your favour.')
      }
      return t('Auf dem Kugelplaneten noch ohne eigene Wirkung. Zählt für den Wundersieg.',
        'No power of its own on the globe yet. Counts towards a wonder victory.')
    }
    // Goal of the match, if the lobby asked for one.
    const goal=()=>config.wonders?.required?t(' Zum Sieg ',' Hold ')+config.wonders.required+
      t(' Wunder halten · ',' wonders to win · ')+clock(config.wonders.seconds*10):''
    const clock=ticks=>{
      const left=Math.ceil(seconds(ticks))
      return Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
    }
    function wonderClock(p){
      const box=$('wonderClock'),rows=frame.countdowns??[]
      box.hidden=!rows.length
      box.replaceChildren(...rows.map(({team,left})=>{
        const row=document.createElement('span'),mine=team===p.team
        row.classList.toggle('foe',!mine)
        row.textContent=(mine?t('Dein Wundersieg · ','Your wonder victory · '):t('Gegnerischer Wundersieg · ','Enemy wonder victory · '))+clock(left)
        return row
      }))
    }
    const shelter=radius=>t('Schützt eigene Gebäude und Einheiten bis ','Keeps your buildings and units within ')+radius+t(' m vor Bekehrung',' m from conversion')
    // The hint of a building without recruits.
    const special=e=>wonderKinds[e?.kind]?power(e.kind)+goal():e?.kind==='Granary'?fields(e):e?.kind==='Hospital'&&frame.care?
      t('Heilt eigene Einheiten bis ','Heals your units within ')+frame.care.radius+' m · +'+points(frame.care.rate)+' / '+seconds(10)+' s':
      e?.kind==='University'&&frame.sermon?shelter(frame.sermon.ward):null
    const sanctuary=radius=>t('Tempel: kein Unheil im Umkreis von ','Temples: no calamity within ')+radius+' m'
    const describe=event=>{
      if($('training').hidden)return
      const focus=panel.querySelector('button:focus-visible')
      const button=event?.type==='focus'?event.target:panel.querySelector('button:hover')??focus
      $('tip').textContent=picking?prompt:button?.ariaLabel??(special(current())??trainingHint)
    }
    const troops=new Map([...roster('AoC'),...archery,...cavalry,...siege].map(u=>[u.object,u]))
    const troopName=u=>t(u.de,u.en)
    const techOf=id=>(config.techs??[]).find(row=>row.id===id)
    function jobName({object,kind}){
      if(kind==='Research'){
        const tech=techOf(object)??{de:'Forschung',en:'Research'}
        return t(tech.de,tech.en)
      }
      const unit=troops.get(object)
      if(!unit)return kinds[kind]??t('Aufstieg','Advance')
      return (kind==='Upgrade'?t('Aufwertung · ','Upgrade · '):'')+troopName(unit)
    }
    const studyArt=tech=>researchArt(tech?.key)??commandArt('research')
    const jobArt=({kind,object})=>kind==='Research'?studyArt(techOf(object)):object?commandArt('soldier',troops.get(object)?.id):art(kind)
    function setupTraining(){
      // Every building has its own grid, so its columns start at one.
      const grids=new Map()
      const column=(site,object)=>{
        if(!grids.has(site))grids.set(site,new Map())
        const columns=grids.get(site)
        if(!columns.has(object))columns.set(object,columns.size+1)
        return columns.get(object)
      }
      for(const row of config.training)if(row.object&&!row.upgrade)column(row.sites[0],row.object)
      recruits.replaceChildren(...config.training.map(row=>{
        const {kind,object,upgrade,previous,sites=['TownCentre']}=row
        const button=document.createElement('button')
        button.type='button'
        button.dataset.train=kind
        button.onfocus=button.onblur=describe
        button.style.setProperty('--art',jobArt(row))
        if(object){
          button.dataset.unit=troops.get(object).id
          button.style.gridColumn=column(sites[0],upgrade?previous:object)
          button.style.gridRow=upgrade?1:2
        }
        button.onclick=event=>{
          const site=current()
          if(!sites.includes(site?.kind)||button.ariaDisabled==='true')return
          $('notice').textContent=''
          if(object)return send({Infantry:{building_id:site.id,object,upgrade,batch:event.shiftKey===true&&!upgrade}})
          send({[event.shiftKey?'TrainFive':'Train']:{building_id:site.id,kind}})
        }
        return button
      }))
      panel.onpointerover=panel.onpointerleave=describe
      jobs.setAttribute('aria-label',t('Warteschlange','Production queue'))
    }
    const sources={Wood:t('Holz','Wood'),Stone:t('Stein','Stone'),Gold:'Gold',Iron:t('Eisen','Iron'),
      Forage:t('Beeren','Berries'),Farm:t('Felder','Farms')}
    // What a step does. Healing repeats on the shared clock of ten ticks.
    function gain(row){
      if(sources[row.resource])return sources[row.resource]+t(': −'+row.percent+' % Arbeitszeit',': −'+row.percent+'% work time')
      const rank=+row.key.match(/\d+$/)?.[0],people=t('Bürger: ','Villagers: '),clergy=t('Priester: ','Priests: '),seers=t('Propheten: ','Prophets: ')
      switch(row.resource){
        case 'Resilience':return people+points(kernel.medical_hp(65,rank))+t(', Angriff ',', attack ')+kernel.medical_attack(rank)
        case 'Healing':return '+'+points(kernel.medical_rate(rank))+' / '+seconds(10)+t(' s bis ',' s within ')+kernel.care_radius(rank,true)+' m'
        case 'Endurance':return people+'+'+Math.round(100*(kernel.medical_speed(rank)/kernel.medical_speed(0)-1))+t(' % Tempo','% speed')
        case 'Sight':return t('Gebäude: +1 m Sicht','Buildings: +1 m sight')
        case 'Ward':return shelter(kernel.ward_radius(1+config.techs.filter(other=>other.resource==='Ward'&&other.id<row.id).length))
        case 'PriestHealth':return clergy+points(kernel.faith_hp(false,rank))
        case 'PriestSpeed':return clergy+'+'+Math.round(100*(kernel.faith_speed(false,rank)/kernel.faith_speed(false,0)-1))+t(' % Tempo','% speed')
        case 'Oratory':return clergy+kernel.faith_range(false,rank)+t(' m Reichweite',' m range')
        case 'ProphetHealth':{
          const power=kernel.faith_regenerate(0,rank)
          return seers+points(kernel.faith_hp(true,rank))+(power>kernel.faith_regenerate(0,rank-1)?t(' · Energie +',' · energy +')+power+' / '+seconds(10)+' s':'')
        }
        case 'ProphetSpeed':return seers+'+'+Math.round(100*(kernel.faith_speed(true,rank)/kernel.faith_speed(true,0)-1))+t(' % Tempo','% speed')
        case 'Foresight':return seers+kernel.faith_range(true,rank)+t(' m Reichweite',' m range')
        case 'Sanctuary':return sanctuary(kernel.temple_radius(rank))
        case 'Persuasion':return t('Dauerhafte Erlaubnis','Lasting permission')
        case 'Contemplation':return clergy+t('Erholung ','recovery ')+seconds(kernel.faith_recovery(false,true))+' s'
        case 'Masonry':return t('Gebäude: +','Buildings: +')+row.percent+t(' % der Grund-TP','% base HP')
        case 'Population':return t('Bevölkerung: +','Population: +')+kernel.medical_population(rank)
      }
    }
    // Buttons stay in place between frames, so clicks and focus survive.
    function studies(site){
      const research=$('research')
      research.setAttribute('aria-label',t('Forschung','Research'))
      const offers=(frame.techs??[]).filter(row=>row.site===site?.kind)
      research.hidden=!offers.length
      const wanted=new Set(offers.map(row=>String(row.id)))
      const shown=new Map([...research.children].map(button=>[button.dataset.tech,button]))
      for(const [id,button] of shown)if(!wanted.has(id))button.remove()
      const busy=site?.queue?.some(job=>job.kind==='Research')
      const full=site?.queue&&productionOrder(site.queue.length).reason==='queue'
      offers.forEach((row,index)=>{
        let button=shown.get(String(row.id))
        if(!button){
          button=document.createElement('button')
          button.type='button'
          button.dataset.tech=row.id
          button.style.setProperty('--art',studyArt(row))
          button.onfocus=button.onblur=describe
          button.onclick=()=>{
            const hall=current()
            if(hall?.kind!==row.site||button.ariaDisabled==='true')return
            $('notice').textContent=''
            send({Research:{building_id:hall.id,tech:row.id}})
          }
        }
        if(research.children[index]!==button)research.insertBefore(button,research.children[index]??null)
        const price=Object.entries(row.cost).filter(([,n])=>n),stock=frame.player.stock
        const missing=price.filter(([key,n])=>stock[key]<n)
        const reason=busy?t('Hier wird bereits geforscht','Already researching here'):full?t('Warteschlange voll','Queue full'):missing.length?
          t('Es fehlen ','Missing ')+missing.map(([key,n])=>(n-stock[key])+' '+materials[key]).join(' + '):''
        const label=[t(row.de,row.en),gain(row),
          price.map(([key,n])=>n+' '+materials[key]).join(' + '),seconds(row.ticks)+' s',reason].filter(Boolean).join(' · ')
        if(button.ariaLabel!==label){
          button.ariaLabel=label
          button.ariaDisabled=String(!!reason)
          describe()
        }
      })
    }
    // Offers change while a building stays selected: finished steps leave, new
    // ages add others. The queue stays visible until its last job is done.
    function workshop(e){
      studies(e)
      // Some buildings only research, so nobody needs a rally point there.
      const trains=!!recruits.querySelector('button:not([hidden])')
      $('rallyTools').hidden=!trains
      $('training').hidden=!trains&&$('research').hidden&&!e?.queue?.length
    }
    let queueKey
    function training({queue,batch},stock){
      const full=productionOrder(queue.length).reason==='queue'
      config.training.forEach((row,index)=>{
        const {cost,ticks,object,upgrade,population=1}=row,name=jobName(row)
        const button=recruits.children[index]
        const price=Object.entries(cost).filter(([,n])=>n)
        const missing=price.filter(([key,n])=>stock[key]<n)
        const reason=upgrade&&frame.research?.includes(object)?t('Bereits beauftragt','Already queued'):full?t('Warteschlange voll','Queue full'):
          !upgrade&&frame.population?.free<population?t('Bevölkerungslimit erreicht','Population limit reached'):missing.length?
          t('Es fehlen ','Missing ')+missing.map(([key,n])=>(n-stock[key])+' '+materials[key]).join(' + '):''
        const costLabel=count=>price.map(([key,n])=>n*count+' '+materials[key]).join(' + ')
        const count=batch?.[index]
        const multi=count?t('Umschalt + Klick oder Eingabe','Shift + click or Enter')+' · '+count+' × '+name+' · '+costLabel(count):''
        const label=[name,costLabel(1),seconds(ticks)+' s',!upgrade&&population>1&&population+t(' Plätze',' places'),reason,multi].filter(Boolean).join(' · ')
        if(button.ariaLabel!==label){
          button.ariaLabel=label
          button.ariaDisabled=String(!!reason)
          describe()
        }
      })
      const building_id=selected,length=queue.length
      const slotId=job=>[job.kind,job.object,job.troop].join(':')
      const key=building_id+':'+queue.map(slotId).join(',')
      if(key!==queueKey){
        queueKey=key
        // Keep focus and hover on unchanged slots while the queue advances.
        // Never reuse a pressed button for another building or unit type.
        while(jobs.childElementCount>length)jobs.lastElementChild.remove()
        queue.forEach((item,index)=>{
          const {kind}=item,slot=building_id+':'+slotId(item)
          let icon=jobs.children[index]
          if(icon?.dataset.slot!==slot){
            const next=document.createElement('button')
            next.type='button'
            next.dataset.slot=slot
            if(icon)icon.replaceWith(next)
            else jobs.append(next)
            icon=next
          }
          icon.style.setProperty('--art',jobArt(item))
          const price=item.cost??(kind==='Advance'?frame.advance.price:config.training.find(row=>row.kind===kind).cost)
          const refund=Object.entries(price).filter(([,n])=>n).map(([id,n])=>n+' '+materials[id]).join(' + ')
          const name=jobName(item)
          icon.ariaLabel=t('Abbrechen','Cancel')+' · '+(index+1)+' · '+name+t(' · Erstattung ',' · Refund ')+refund
          icon.onfocus=icon.onblur=describe
          const cancel=()=>{
            if(selected!==building_id||queueKey!==key)return
            $('notice').textContent=''
            send({CancelJob:{building_id,index,length,kind,seen_tick:frame.tick}})
          }
          icon.onclick=cancel
          icon.oncontextmenu=event=>{event.preventDefault();cancel()}
        })
        describe()
      }
      const job=queue[0]
      $('remaining').textContent=job?jobName(job)+' · '+
        (job.ticks_left?seconds(job.ticks_left).toFixed(1)+' s':t('Wartet auf Platz','Waiting for space')):''
    }
    function choices(){
      const e=current(),box=$('action')
      if(picking&&picking!==e?.id)aimRally(false)
      box.replaceChildren()
      const add=(id,name)=>box.add(new Option(name,id))
      assigning=false
      paintSlots()
      squad.hidden=!mobile(e)||!config.formationLimit
      squad.textContent=extra.size?(extra.size+1)+t(' ausgewählt · Gruppe lösen',' selected · Ungroup'):
        t('Gleiche im Umkreis · 30 m','Same type nearby · 30 m')
      squad.title=t('Umschalt + Klick für einzelne Gruppenmitglieder','Shift + click to toggle individual members')
      if(extra.size){
        for(const [id,label] of Object.entries(forms))add(id,label)
        box.value=formation
      }else if(mobile(e)){
        add('move',t('Gehen','Move'))
        if(e.kind==='Villager'){
          const building=kind=>{
            const quote=config.buildings?.find(row=>row.kind===kind)
            const details=quote?[...Object.keys(materials).filter(k=>quote.cost[k]).map(k=>quote.cost[k]+' '+materials[k]),
              seconds(quote.ticks)+' s']:[]
            add(kind,[kinds[kind],...details].join(' · '))
          }
          if(frame.player.epoch>=3&&config.buildings?.some(row=>row.kind==='Granary')){
            building('Granary')
            building('Farm')
          }
          if(config.buildings?.some(row=>row.kind==='House'))building('House')
          if(config.buildings?.some(row=>row.kind==='Barracks')??frame.player.start_epoch)building('Barracks')
          for(const {kind,from,to} of config.buildings??[])
            if((['Archery','Stable','Hospital','Workshop','University','Temple'].includes(kind)||wonderKinds[kind])&&frame.player.epoch>=from&&frame.player.epoch<=to)building(kind)
          if(frame.player.start_epoch||body.kind==='Moon'){
            for(const kind of Object.keys(resources)){
              if(!frame.entities.some(row=>row.kind===kind))continue
              const pickup=body.kind==='Moon'&&lunarOrders[kind]
              add('gather-'+kind,pickup||t('Sammeln · ','Gather · ')+labels[kind])
            }
          }
          if(frame.player.space_flight)building('Launchpad')
          building('TownCentre')
        }
        if(e.kind==='Prophet'&&frame.prophecy)for(const [key,spell] of Object.entries(spells))
          add('cast-'+key,t(spell.de,spell.en)+' · '+kernel.disaster_stat(spell.index,0)+t(' Energie',' energy'))
        if(frame.player.space_flight)names.forEach((name,i)=>{if(i!==body.id)add('fly'+i,'↗ '+name)})
      }
      hud.buildings()
      $('orders').hidden=!mobile(e)
      for(const [index,{sites=['TownCentre']}] of config.training.entries())
        recruits.children[index].hidden=!sites.includes(e?.kind)
      recruits.classList.toggle('tiers',hall(e)&&config.training.some(row=>row.upgrade&&row.sites.includes(e.kind)))
      workshop(e)
      $('execute').disabled=!box.length
      if(!e){
        if(selected===null){$('tip').textContent=t('Einheit auswählen.','Select a unit.');return}
        $('tip').textContent=t('Keine eigenen Einheiten auf diesem Himmelskörper.','No units of yours on this body.')
        return
      }
      if(extra.size){
        $('tip').textContent=t('Rechtsklick für Marsch, Angriff oder Sammeln. Strg + Klick fügt Einheiten hinzu.',
          'Right-click to move, attack or gather. Ctrl + click adds units.')
        return
      }
      if(!$('training').hidden)return describe()
      if(!mobile(e)){
        $('tip').textContent=special(e)??(
          e.kind==='Farm'?(e.granary?t('Ein Bürger kann dieses Feld per Rechtsklick bewirtschaften.','Right-click with a villager to work this field.'):
            t('Kornspeicher zerstört. Die Ernte ruht.','Granary destroyed. Harvest halted.')):e.kind==='House'?t('Wohnhäuser im Umkreis des Stadtzentrums schützen Bürger und Soldaten durch Moral.',
          'Houses near a town centre protect villagers and soldiers through morale.'):e.kind==='Barracks'?t('Fertige Kasernen zählen für den Epochenaufstieg.','Completed barracks count towards advancement.'):
          t('Zum Start eine Einheit in der Nähe auswählen.','Select a nearby unit to launch.'))
        return
      }
      if(!frame.player.space_flight){
        $('tip').textContent=t('Rechtsklick zum Gehen, Sammeln oder Angreifen. Gebäude mit Linksklick platzieren.',
          'Right-click to move, gather or attack. Left-click to place buildings.')
        return
      }
      $('tip').textContent=t('Rechtsklick für Befehle, Linksklick zum Bauen. Für Reisen bis 12 m an die Rampe gehen.',
        'Right-click to give orders, left-click to build. For flights, move within 12 m of a pad.')
    }
    const town=()=>own().find(e=>e.kind==='TownCentre'&&e.queue.length<8)
    $('advance').onclick=()=>{
      const site=town()
      if(site&&!$('advance').disabled)send({Advance:{building_id:site.id}})
    }
    function progression(p){
      $('intro').textContent=(p.profile??'AoC')+' · '+p.epoch+' · '+epochName(p.epoch)
      $('age').title=t('Endepoche · ','Final epoch · ')+epochName(config.endEpoch)
      const next=frame.advance
      $('nextAge').hidden=!next
      hud.progress(next&&next.remaining!==null?{name:epochName(next.target),left:next.remaining,total:next.ticks,seconds:seconds(next.remaining)}:null)
      if(!next)return
      const {price,built,required,target,remaining}=next
      const funds=p.stock.food>=price.food&&p.stock.gold>=price.gold&&p.stock.iron>=price.iron
      const button=$('advance')
      button.disabled=remaining!==null||built<required||!funds||!town()
      $('agePrice').textContent=remaining!==null?
        t('Aufstieg im Stadtzentrum','Advancing at town centre'):
        [t('Kasernen ','Barracks ')+built+'/'+required,price.food+t(' Nahrung',' food'),price.gold+' Gold',price.iron+t(' Eisen',' iron')].join(' · ')
      button.title=$('agePrice').textContent
      button.textContent=remaining!==null?epochName(target)+' · '+seconds(remaining).toFixed(1)+' s':
        !town()?t('Freies Stadtzentrum nötig','Available town centre required'):t('Aufstieg · ','Advance · ')+epochName(target)
    }
    let watching,responding
    const alerts=names.map((name,id)=>{
      const button=document.createElement('button')
      button.type='button'
      button.hidden=true
      button.textContent=t('Angriff · ','Under attack · ')+name
      button.title=t('Zum Angriffsort springen','Show attack location')
      button.onclick=()=>{
        const event=frame?.attacks?.[id]
        if(!event||finished||body.id===id)return
        watching=null
        responding=event
        send({SetCamera:{body_id:id}})
      }
      return button
    })
    $('attackAlerts').replaceChildren(...alerts)
    const watch=$('watchFlight')
    const nextFlight=()=>frame.flights.filter(f=>f.up).sort((a,b)=>a.ticks-b.ticks)[0]
    watch.onclick=()=>{
      const flight=nextFlight()
      if(!flight)return
      responding=null
      watching=flight
      if(body.id===flight.to)centreOn(flight,true,31)
      else send({SetCamera:{body_id:flight.to}})
    }
    function render(){
      const p=frame.player,change=body?.id!==p.viewed_body
      showCheats(config.solo&&config.seat===0&&!finished,p.fast_build)
      body=config.bodies[p.viewed_body]
      $('orbit').value=body.id
      for(const [id,button] of alerts.entries()){
        button.hidden=!frame.attacks?.[id]
        button.disabled=responding?.body_id===id
      }
      const next=nextFlight()
      watch.hidden=!next
      if(next)watch.textContent=t('Anflug ansehen · ','Watch approach · ')+names[next.to]
      const lunar=body.kind==='Moon'
      labels=lunar?lunarKinds:kinds
      resources=lunar?lunarDeposits:deposits
      const sources=p.start_epoch||lunar?Object.keys(resources).filter(kind=>frame.entities.some(row=>row.kind===kind)):[]
      const units=own(),key=body.id+':'+p.epoch+':'+units.map(e=>e.id+'-'+(e.troop??'')).join(',')+':'+sources.join(',')
      const count=units.filter(available).length
      const idleLabel=t('Untätig','Idle')+' · '+count
      if(idle.textContent!==idleLabel){
        idle.textContent=idleLabel
        idle.disabled=!count
        idle.title=t('Nächster untätiger Bürger (.)','Next idle villager (.)')+
          (config.formationLimit?t(' · Umschalt zum Hinzufügen',' · Shift to add'):'')
        idle.ariaLabel=idleLabel+' · '+idle.title
      }
      if(key!==signature){
        const flight=!change&&current()&&$('action').value.startsWith('fly')?$('action').value:null
        $('legend').replaceChildren(...sources.map(kind=>{
          const label=document.createElement('span')
          label.style.color=resources[kind]
          label.textContent='● '+labels[kind]
          return label
        }))
        signature=key
        updateFacilities(units)
        bank??=groupSlots(activeRoom,config.seat)
        slots=bank.visit(body.id,units.filter(mobile).map(row=>row.id),config.formationLimit)
        if(config.formationLimit)bank.persist()
        $('unit').replaceChildren(...units.map(e=>new Option((e.unitLabel??kinds[e.kind])+' · '+e.id,e.id)))
        if(change)extra.clear()
        for(const id of extra)if(!units.some(row=>row.id===id&&mobile(row)))extra.delete(id)
        if(!current()&&(selected!==null||change)){
          selected=extra.values().next().value??units.find(mobile)?.id??units[0]?.id
          extra.delete(selected)
        }
        $('unit').value=selected
        choices()
        if(flight)$('action').value=flight
      }
      const site=config.landings[body.id]
      let e=current()
      if(responding?.body_id===body.id){
        // A lethal blow still has a location. Never select an unrelated unit.
        e=units.find(row=>row.id===responding.unit_id)
        extra.clear()
        selected=e?.id??null
        $('unit').value=selected
        choices()
        centreOn(e??responding,true,42)
        responding=null
      }else if(watching?.to===body.id){
        if(change)centreOn(watching,true,31)
        const landed=units.find(row=>row.id===watching.passenger)
        if(landed){
          e=landed
          extra.clear()
          selected=landed.id
          $('unit').value=selected
          choices()
          watching=null
        }else if(!frame.flights.some(f=>f.passenger===watching.passenger))watching=null
      }else if(change||follow&&e&&vec(e.up).angleTo(centre)*body.radius>span*.425)
        centreOn(e??{up:site.landing_up,forward:site.landing_forward})
      for(const {button,kind} of shortcuts.values()){
        const active=String(!!e&&facilityOf(e)===kind)
        if(button.ariaPressed!==active)button.ariaPressed=active
      }
      updateBoarding()
      construction(e)
      showCargo(units)
      sermonHint(e)
      stop.hidden=!config.canStop||!mobile(e)
      stop.disabled=stop.hidden||!units.some(row=>(row.id===selected||extra.has(row.id))&&row.order!=='Idle')
      const vision=remember(frame.entities,body,frame.explored)
      showVision(vision)
      sites=constructionSites(frame)
      const display=sites.length?{...frame,entities:frame.entities.concat(sites)}:frame
      contacts.sync(display,body,selected,labels,resources,globePick,extra,config.formationLimit&&!finished?selectBox:null)
      land(display.entities,config.landscape>0)
      ctx.putImageData(ground,0,0)
      shade(ctx,vision,centre,project,scale)
      if(rim<425){
        ctx.strokeStyle='#897957'
        ctx.lineWidth=3
        ctx.beginPath()
        ctx.arc(300,300,rim-1.5,0,2*Math.PI)
        ctx.stroke()
      }
      // Keep symbols legible at long range without covering half the map.
      const symbol=Math.max(.34,Math.min(1,80/span))
      const point=e?.order?.Rally?.target_up
      clearRally.hidden=!point
      const attack=e?.order?.Attack
      const targetId=attack?.target_id??e?.order?.Convert?.target_id??e?.order?.Invoke?.target_id??e?.order?.Gather?.resource_id??e?.order?.ReturnResource?.depot_id
      const target=e?.order?.FoundBuilding?.target_up??(e?.order?.Invoke?.target_id==null?e?.order?.Invoke?.target_up:null)??e?.order?.MoveTo?.target_up
        ??(targetId!=null?frame.entities.find(row=>row.id===targetId)?.up:null)
      const routeInfo=$('routeInfo')
      routeInfo.hidden=!target||!e?.via?.length
      if(!routeInfo.hidden){
        let metres=0,last=vec(e.up)
        for(const up of [...e.via,target]){
          const next=vec(up)
          metres+=last.angleTo(next)*body.radius
          last=next
        }
        routeInfo.textContent=(attack?t('Angriffsweg · ','Attack route · '):t('Landweg · noch ','Land route · '))+Math.ceil(metres)+t(' m',' m left')
      }
      const paths=[]
      if(target)paths.push([e,target])
      for(const row of units){
        if(!extra.has(row.id))continue
        const goalId=row.order?.Attack?.target_id??row.order?.Convert?.target_id??row.order?.Invoke?.target_id??row.order?.Gather?.resource_id??row.order?.ReturnResource?.depot_id
        const destination=row.order?.MoveTo?.target_up??(goalId!=null&&frame.entities.find(other=>other.id===goalId)?.up)
        if(destination)paths.push([row,destination])
      }
      for(const [member,goal] of paths){
        if(vec(member.up).dot(centre)<=0&&rim>=850)continue
        const [x,y]=project(goal)
        ctx.strokeStyle=member.order?.Attack?'#fa7868':member.order?.Gather||member.order?.ReturnResource?'#93e7ac':'#ffda88'
        ctx.lineWidth=2
        ctx.beginPath()
        ctx.moveTo(...project(member.up))
        // Local views stop at the horizon. The full chart includes both hemispheres.
        for(const up of [...(member.via??[]),goal]){
          ctx.lineTo(...project(up))
          if(vec(up).dot(centre)<=0&&rim>=850)break
        }
        ctx.stroke()
        const r=extra.size?5:14
        if(rim<850||vec(goal).dot(centre)>0)ctx.strokeRect(x-r,y-r,2*r,2*r)
      }
      if($('action').value==='Farm'&&config.plotReach){
        ctx.save()
        for(const store of units.filter(row=>row.kind==='Granary'&&row.plots<8)){
          const [x,y]=project(store.up)
          ctx.beginPath()
          ctx.arc(x,y,config.plotReach*scale,0,Math.PI*2)
          ctx.strokeStyle='#c8e785'
          ctx.lineWidth=2
          ctx.stroke()
        }
        ctx.restore()
      }
      const ward=frame.entities.find(row=>row.id===selected&&row.owner===p.seat)
      const reach=ward?.kind==='Hospital'?frame.care?.radius:ward?.kind==='University'?frame.sermon?.ward:ward?.kind==='Priest'?frame.sermon?.range:
        ward?.kind==='Temple'?frame.prophecy?.shelter:ward?.kind==='Prophet'?frame.prophecy?.range:null
      const circle=(up,metres,color)=>{
        ctx.save()
        ctx.beginPath()
        ctx.arc(...project(up),metres*scale,0,Math.PI*2)
        ctx.strokeStyle=color
        ctx.lineWidth=2
        ctx.stroke()
        ctx.restore()
      }
      if(reach&&!extra.size)circle(ward.up,reach,mobile(ward)?'#ffda88':'#a6e6c5')
      if(casting())for(const row of frame.entities)if(row.kind==='Temple')circle(row.up,shelterOf(row),'#69cfaa')
      for(const row of frame.calamities??[])
        if(rim<850||vec(row.up).dot(centre)>0)circle(row.up,row.radius,'#'+spells[row.spell].color.toString(16).padStart(6,'0'))
      for(const site of sites){
        if(rim>=850&&vec(site.up).dot(centre)<=0)continue
        const [x,y]=project(site.up)
        ctx.save()
        ctx.translate(x,y)
        ctx.scale(symbol,symbol)
        ctx.translate(-x,-y)
        ctx.strokeStyle=site.builder===selected?'#fff':'#ffe1a3'
        ctx.fillStyle='#503e26'
        ctx.lineWidth=3
        ctx.setLineDash([6,4])
        ctx.fillRect(x-22,y-22,44,44)
        ctx.strokeRect(x-22,y-22,44,44)
        ctx.fillStyle='#ffce74'
        ctx.fillRect(x-18,y+12,36*site.progress,6)
        ctx.restore()
      }
      for(const row of frame.entities){
        const [x,y]=project(row.up)
        if(rim>=850&&vec(row.up).dot(centre)<0)continue
        ctx.save()
        ctx.translate(x,y)
        ctx.scale(symbol,symbol)
        ctx.translate(-x,-y)
        const mine=row.owner===p.seat
        ctx.fillStyle=mine?'#ffda88':row.owner!==null?'#fa7868':resources[row.kind]??'#beaf9c'
        ctx.beginPath()
        if(hall(row))ctx.rect(x-31,y-21,62,42)
        else if(siteTypes[row.kind])ctx.rect(x-21,y-21,42,42)
        else ctx.arc(x,y,mobile(row)?9:6,0,Math.PI*2)
        ctx.fill()
        if(row.id===selected||extra.has(row.id)){
          ctx.strokeStyle='#fff';ctx.lineWidth=3
          ctx.beginPath();ctx.arc(x,y,extra.size?12:26,0,Math.PI*2);ctx.stroke()
        }
        ctx.restore()
      }
      if(point&&(rim<850||vec(point).dot(centre)>0)){
        const [x,y]=project(point)
        ctx.save()
        ctx.strokeStyle='#ffdf91'
        ctx.lineWidth=3
        ctx.setLineDash([9,6])
        ctx.beginPath();ctx.moveTo(...project(e.up));ctx.lineTo(x,y);ctx.stroke()
        ctx.setLineDash([])
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-48);ctx.stroke()
        ctx.fillStyle='#ffbf40'
        ctx.beginPath();ctx.moveTo(x,y-48);ctx.lineTo(x+34,y-48);ctx.lineTo(x+24,y-36)
        ctx.lineTo(x+34,y-24);ctx.lineTo(x,y-24);ctx.fill()
        ctx.restore()
      }
      if(!extra.size)workshop(e)
      if(!$('training').hidden)training(e,p.stock)
      progression(p)
      wonderClock(p)
      hud.update(p,current(),$('intro').textContent,frame.flights,names,seconds,frame.population)
      if(frame.victory!=='Ongoing'){
        finished=true
        contacts.clear()
        $('globeTools').hidden=true
        clearSession(activeRoom)
        const won=frame.victory.TeamWon,held=frame.countdowns?.some(row=>row.team===won&&!row.left)
        $('status').textContent=won===undefined?t('Unentschieden','Draw'):
          (won===p.team?t('Sieg','Victory'):t('Niederlage','Defeat'))+(held?t(' · Weltwunder',' · Wonders'):'')
        hud.show(false)
        $('reconnectMatch').hidden=true
      }
    }
    function selectEntity(row,align=true,add=false){
      if(!row)return
      watching=null
      if(add)extra.add(selected)
      else extra.clear()
      selected=row.id
      $('unit').value=selected
      centreOn(row,align)
      choices()
      render()
    }
    $('unit').onchange=()=>selectEntity(own().find(row=>row.id===+$('unit').value))
    $('orbit').onchange=()=>{responding=watching=null;send({SetCamera:{body_id:+$('orbit').value}})}
    $('centreUnit').onclick=()=>{
      watching=null
      const site=config.landings[body.id]
      centreOn(current()??{up:site.landing_up,forward:site.landing_forward},true,80)
      render()
    }
    function globePick(up,forward,hit,extend,button){
      if(finished)return
      if(picking)return button===2?aimRally(false):placeRally(up)
      if(button===2){
        if(!panel.hidden)return placeRally(up)
        if(!extra.size&&mobile(current())&&$('action').value!=='move'){
          $('action').value='move'
          return updateBoarding()
        }
        if(hit?.owner===config.seat){
          if(!hit.builder&&hit.kind==='Farm'&&!extra.size&&current()?.kind==='Villager')send({Gather:{unit_id:selected,resource_id:hit.id}})
          return
        }
        return order(up,forward,hit)
      }
      if(hit?.owner===config.seat&&(extra.size||!mobile(current())||$('action').value==='move')){
        if(hit.builder)return selectEntity(own().find(row=>row.id===hit.builder),false)
        if(extend==='add'&&(selected===hit.id||extra.has(hit.id)))return
        if(extend&&config.formationLimit&&mobile(hit)&&mobile(current()))return groupSelection(hit)
        return selectEntity(hit,false)
      }
      if(button===0&&(extra.size||!mobile(current())||$('action').value==='move')){
        if(!extend&&!hit){
          selected=null
          extra.clear()
          $('unit').selectedIndex=-1
          choices()
          render()
        }
        return
      }
      order(up,forward,hit)
    }
    // Same conditions as in the simulation, with the reason for the player.
    function preach(e,target){
      const {range,priests,buildings}=frame.sermon,say=text=>{$('notice').textContent=text}
      const distance=vec(e.up).angleTo(vec(target.up))*body.radius
      if(target.kind==='Priest'&&!priests)return say(t('Dafür fehlt die Forschung „Priester bekehren“.','This needs the research “Convert priests”.'))
      if(convertible.has(target.kind)&&!buildings)return say(t('Dafür fehlt die Forschung „Gebäude bekehren“.','This needs the research “Convert buildings”.'))
      if(!['Soldier','Priest'].includes(target.kind)&&!convertible.has(target.kind))
        return say(t('Dieses Ziel lässt sich nicht bekehren.','This target cannot be converted.'))
      if(e.cooldown)return say(t('Erholung läuft · ','Still recovering · ')+seconds(e.cooldown).toFixed(1)+' s')
      if(distance>range)return say(t('Zu weit weg · ','Too far away · ')+Math.ceil(distance)+t(' m von ',' m of ')+range+' m')
      send({Convert:{unit_id:e.id,target_id:target.id}})
    }
    const casting=()=>$('action').value.startsWith('cast-')&&!extra.size?$('action').value.slice(5):null
    // Strange temples only show their basic ward. Research stays private.
    const shelterOf=row=>row.owner===config.seat?frame.prophecy.shelter:kernel.temple_radius(0)
    // Seconds until the prophet has the energy and is rested.
    const spellWait=(e,key)=>seconds(kernel.invocation_wait(e.power,prophetRank(),e.cooldown,frame.tick%10,spells[key].index))
    const prophetRank=()=>{
      for(let rank=4;rank;rank--)if(kernel.faith_regenerate(0,rank)===frame.prophecy.renewal)return rank
      return 0
    }
    // Same conditions as in the simulation, with the reason for the player.
    function invoke(e,key,up,hit){
      const say=text=>{$('notice').textContent=text},spell=spells[key],metres=point=>vec(point).angleTo(vec(up))*body.radius
      const targeted=key==='Firestorm'||key==='Plague'
      const fits=row=>row.owner!=null&&!row.builder&&(key==='Plague'?mobile(row)&&row.affliction!=='Plague':siteTypes[row.kind]&&row.kind!=='Temple'&&!row.burning)
      let target
      if(targeted){
        target=hit&&fits(hit)?hit:frame.entities.filter(row=>fits(row)&&metres(row.up)<(mobile(row)?1.6:5))
          .sort((a,b)=>metres(a.up)-metres(b.up))[0]
        if(!target)return say(key==='Plague'?t('Eine sichtbare Einheit anklicken.','Click a unit in sight.'):
          t('Ein sichtbares Gebäude anklicken, das noch nicht brennt. Tempel sind geschützt.','Click a visible building that is not on fire yet. Temples are protected.'))
        up=target.up
      }else if(hit&&!hit.builder)up=hit.up
      if(spellWait(e,key))return say((kernel.disaster_stat(spell.index,0)>e.power?t('Zu wenig Energie · ','Not enough energy · '):t('Erholung läuft · ','Still recovering · '))+spellWait(e,key).toFixed(1)+' s')
      const distance=metres(e.up)
      if(distance>frame.prophecy.range)return say(t('Zu weit weg · ','Too far away · ')+Math.ceil(distance)+t(' m von ',' m of ')+frame.prophecy.range+' m')
      if(frame.entities.some(row=>row.kind==='Temple'&&metres(row.up)<=shelterOf(row)))return say(t('Ein Tempel schützt diesen Ort.','A temple protects this place.'))
      send({Invoke:{unit_id:e.id,spell:key,target_id:target?.id??null,target_up:target?null:up}})
      $('action').value='move'
      updateBoarding()
    }
    function prophetHint(e){
      if(extra.size||!frame.prophecy)return
      const active=casting(),order=e.order?.Invoke
      for(const button of $('buildShortcuts').querySelectorAll('[data-build^=cast-]')){
        const key=button.dataset.build.slice(5),spell=spells[key],wait=spellWait(e,key)
        const [cost,radius]=[0,1].map(i=>kernel.disaster_stat(spell.index,i))
        const label=[t(spell.de,spell.en),cost+t(' Energie',' energy'),radius+t(' m Radius',' m radius'),effect(key),
          wait?t('bereit in ','ready in ')+wait.toFixed(1)+' s':'',bindings[spell.art].replace(/^Key/,'')].filter(Boolean).join(' · ')
        if(button.ariaLabel!==label)button.title=button.ariaLabel=label
        button.classList.toggle('waiting',!!wait)
      }
      const energy=t('Energie ','Energy ')+e.power+'/100'
      $('tip').textContent=order?t(spells[order.spell].de,spells[order.spell].en)+' · '+seconds(order.ticks_left).toFixed(1)+' s · '+energy:
        active?t(spells[active].de,spells[active].en)+' · '+(active==='Firestorm'?t('Gebäude anklicken','Click a building'):active==='Plague'?t('Einheit anklicken','Click a unit'):t('Ort anklicken','Click a place'))+
          t(' · Reichweite ',' · range ')+frame.prophecy.range+' m · '+energy:
        energy+' · +'+frame.prophecy.renewal+' / '+seconds(10)+' s · '+(e.cooldown?t('Erholung ','Recovering ')+seconds(e.cooldown).toFixed(1)+' s':t('Unheil wählen. Es trifft auch eigene Ziele.','Choose a calamity. It also hits your own.'))
    }
    function effect(key){
      const [pulses,damage]=[2,3].map(i=>kernel.disaster_stat(spells[key].index,i))
      const each=pulses+' × '+damage
      switch(key){
        case 'Firestorm':return each+t(' Schaden, springt auf Nachbarn über',' damage, spreads to neighbours')
        case 'Earthquake':return each+t(' Schaden an Gebäuden',' damage to buildings')
        case 'Volcano':return each+t(' Schaden, Einschläge bis ',' damage, impacts of ')+kernel.disaster_stat(3,4)+' m'
        case 'Malaria':return each+t(' Schaden an Einheiten, nie tödlich',' damage to units, never fatal')
        case 'Plague':return each+t(' % der TP, ansteckend','% of HP, contagious')
      }
    }
    // Live state of a single priest. Everyone else keeps the general hint.
    function sermonHint(e){
      if(e?.kind==='Prophet')return prophetHint(e)
      if(e?.kind!=='Priest'||extra.size||!frame.sermon)return
      const left=e.order?.Convert?.ticks_left
      $('tip').textContent=left?t('Bekehrt · ','Converting · ')+seconds(left).toFixed(1)+' s':
        e.cooldown?t('Erholung · ','Recovering · ')+seconds(e.cooldown).toFixed(1)+' s':
        t('Gegnerischen Soldaten rechts anklicken · Reichweite ','Right-click an enemy soldier · range ')+frame.sermon.range+' m'
    }
    function order(target_up,target_forward,hit){
      const e=current(),action=$('action').value
      if(!e||target_up&&(!mobile(e)||action.startsWith('fly')))return
      $('notice').textContent=''
      if(!mobile(e))return
      if(action.startsWith('gather-')){
        const origin=vec(e.up)
        const source=frame.entities.filter(row=>row.kind===action.slice(7))
          .sort((a,b)=>vec(a.up).distanceToSquared(origin)-vec(b.up).distanceToSquared(origin))[0]
        if(source)send({Gather:{unit_id:e.id,resource_id:source.id}})
        return
      }
      if(action.startsWith('fly')){
        const to_body=Number(action.slice(3))
        const passenger_ids=config.boarding?boarding.passengers():[e.id]
        if(passenger_ids.length)send({LaunchTransfer:{passenger_ids,from_body:body.id,to_body,...config.landings[to_body]}})
        return
      }
      if(!target_up){$('notice').textContent=t('Ziel auf der Karte oder dem Globus anklicken.','Click a target on the map or globe.');return}
      if(casting())return invoke(e,casting(),target_up,hit)
      if(!extra.size&&action!=='move'){
        pendingSite={builder_id:e.id,kind:action,body_id:body.id,target_up,
          target_forward:placement.heading(target_up,target_forward)}
        return send({FoundBuilding:pendingSite})
      }
      const target=hit??frame.entities.filter(row=>row.owner!==config.seat)
        .map(row=>({row,distance:vec(row.up).distanceTo(vec(target_up))*body.radius}))
        .filter(item=>item.distance<1.6).sort((a,b)=>a.distance-b.distance)[0]?.row
      if(extra.size){
        const unit_ids=[selected,...extra]
        if(target?.owner===null){
          const workers=unit_ids.filter(id=>frame.entities.some(row=>row.id===id&&row.kind==='Villager'))
          if(workers.length===1)return send({Gather:{unit_id:workers[0],resource_id:target.id}})
          if(workers.length>1)return send({GatherGroup:{unit_ids:workers,resource_id:target.id}})
        }
        if(target?.owner!=null&&target.owner!==config.seat)
          return send({AttackGroup:{unit_ids,target_id:target.id}})
        return send({MoveGroup:{unit_ids,body_id:body.id,target_up,target_forward,formation:action}})
      }
      if(target?.owner===null)return send({Gather:{unit_id:e.id,resource_id:target.id}})
      if(target&&e.kind==='Priest')return preach(e,target)
      if(target&&e.kind==='Prophet'){
        $('notice').textContent=t('Propheten tragen keine Waffen. Wähle unten ein Unheil.','Prophets carry no weapons. Choose a calamity below.')
        return
      }
      if(target)return send({Attack:{unit_id:e.id,target_id:target.id}})
      send({Move:{unit_id:e.id,body_id:body.id,target_up}})
    }
    $('execute').onclick=()=>order()
    canvas.oncontextmenu=ev=>{
      ev.preventDefault()
      if(!frame||finished)return
      const up=unproject(...mapPoint(ev))
      if(up)globePick(up,headingAt(up),null,false,2)
    }
    canvas.onpointermove=ev=>{
      if(!frame||finished)return
      placement.aim(()=>{
        const up=unproject(...mapPoint(ev))
        return up&&{up,forward:headingAt(up)}
      })
    }
    canvas.onpointerleave=()=>placement.aim(null)
    canvas.onclick=ev=>{
      if(!frame||finished)return
      const point=mapPoint(ev),up=unproject(...point)
      if(!up)return
      if(picking)return placeRally(up)
      // Explicit placement and targeting modes take precedence over selection.
      if(extra.size||!mobile(current())||$('action').value==='move'){
        const hit=frame.entities.concat(sites).filter(row=>row.owner!=null&&(rim<850||vec(row.up).dot(centre)>0)).map(row=>{
          const [x,y]=project(row.up),size=Math.max(.34,80/span),dx=Math.abs(point[0]-x)/size,dy=Math.abs(point[1]-y)/size
          const distance=Math.hypot(dx,dy)
          const inside=row.builder?dx<=22&&dy<=22:mobile(row)?distance<=12:hall(row)?dx<=31&&dy<=21:dx<=21&&dy<=21
          return {row,distance,inside}
        }).filter(item=>item.inside).sort((a,b)=>a.distance-b.distance)[0]
        if(hit){
          if(hit.row.builder)return selectEntity(own().find(row=>row.id===hit.row.builder))
          if(hit.row.owner!==config.seat)return ev.pointerType==='touch'?order(hit.row.up,headingAt(hit.row.up),hit.row):undefined
          if(ev.ctrlKey&&(selected===hit.row.id||extra.has(hit.row.id)))return
          if((ev.ctrlKey||ev.shiftKey)&&config.formationLimit&&mobile(hit.row)&&mobile(current()))return groupSelection(hit.row)
          return selectEntity(hit.row)
        }
      }
      if((ev.pointerType!=='touch'||span>80)&&(extra.size||!mobile(current())||$('action').value==='move')){
        centreOn({up})
        follow=false
        render()
        return
      }
      order(up,headingAt(up))
    }
    socket.onmessage=({data})=>{
      const msg=JSON.parse(data)
      if(msg.invite){
        const url=matchUrl()
        url.searchParams.set('seed',open.seed)
        url.searchParams.set('radius',open.radius)
        url.searchParams.set('startEpoch',open.epoch)
        url.searchParams.set('endEpoch',open.end_epoch)
        url.searchParams.set('moraleMode',open.morale_mode)
        if(open.wonders){
          url.searchParams.set('wonderTarget',open.wonders.required)
          url.searchParams.set('wonderSeconds',open.wonders.seconds)
        }
        url.searchParams.set('profile',open.profile)
        url.hash='join='+msg.invite
        invite.href=url.href
        invite.hidden=copy.hidden=false
        $('intro').textContent=open.profile+' · '+epochName(open.epoch)+t(' · Startwert ',' · Seed ')+open.seed+' · '+open.radius+' m'
        $('invite').textContent=t('Einladungslink für Spieler 2','Invite link for player 2')
        $('status').textContent=t('Link kopieren und innerhalb von fünf Minuten teilen.','Copy and share this link within five minutes.')
      }else if(msg.bodies){
        config=msg
        if(msg.solo)$('title').textContent=t('Kugelpartie · gegen KI','Globe match · vs AI')
        setupTraining()
        if(msg.room){
          activeRoom=msg.room
          if(msg.token){
            activeToken=msg.token
            writeSession(msg.room,msg.token,msg.seat,msg.seed,msg.bodies[0].radius,msg.profile)
          }
          history.replaceState(null,'',location.pathname+location.search+'#match='+msg.room)
        }
        clearInvitation()
        $('reconnectMatch').hidden=true
        if(!readSession(activeRoom))$('notice').textContent=t('Zugang konnte in diesem Tab nicht gespeichert werden.','Unable to store seat access in this tab.')
        else if(msg.reconnected)$('notice').textContent=t('Wiederverbunden.','Reconnected.')
      }else if(msg.saved){
        $('notice').textContent=t(
          `Gespeichert · Takt ${msg.tick} · Replay ${msg.replay_orders}`,
          `Saved · tick ${msg.tick} · replay ${msg.replay_orders}`)
      }else if(msg.rejected)$('notice').textContent=msg.move?
        t('Marsch nicht möglich. Prüfe, ob das Ziel über Land erreichbar ist.','Cannot move. Check whether the destination is reachable by land.'):t('Befehl abgelehnt. Ziel und Reichweite prüfen.','Order rejected. Check target and range.')
      else{
        if(!frame&&activeRoom){
          const url=matchUrl()
          url.searchParams.set('seed',config.seed)
          url.searchParams.set('startEpoch',msg.player.start_epoch??15)
          url.searchParams.set('endEpoch',config.endEpoch)
          if(config.moraleMode)url.searchParams.set('moraleMode',config.moraleMode)
          url.searchParams.set('profile',msg.player.profile??'AoC')
          history.replaceState(null,'',url)
        }
        if(msg.catalogue){
          config.training=msg.catalogue
          setupTraining()
          signature=queueKey=undefined
        }
        for(const e of msg.entities){
          const u=troops.get(e.troop)
          if(u)Object.assign(e,{unit:u.id,gear:u.gear,unitLabel:troopName(u),interval:u.interval})
        }
        msg.tickMs=config.tickMs
        frame=msg
        morning??=sunrise()
        sky(frame.tick,config.tickMs??100,morning)
        hud.show(true)
        render()
      }
    }
    socket.onclose=()=>{
      clearTimeout(panned)
      onPan(null)
      placement.select(null)
      document.removeEventListener('keydown',escape)
      contacts.clear()
      $('globeTools').hidden=true
      if(!finished){
        $('status').textContent=activeRoom&&activeToken
          ?t('Verbindung getrennt · Spielstand gespeichert.','Disconnected · match saved.')
          :t('Verbindung beendet oder Einladung ungültig.','Disconnected or invalid invitation.')
        $('reconnectMatch').hidden=!(activeRoom&&activeToken)
      }
      clearInvitation()
      hud.show(false)
    }
  }
}
