import {soloCheats} from './solo-cheats.js'
import {home} from './home.js'
import {reconHint,reconSight,reconReady} from './recon.js'
import {ageProgress} from './age-progress.js'
import {matchRate,elapsedSeconds,remainingSeconds} from './hud-time.js'
import {palisadesAvailable,palisadesReady,palisadesArmor,palisadesAction,palisadesHint,palisadesLabel} from './palisades.js'
import {siteLimit,miningHint} from './mining.js'
import {isTower,towerCapacity,towerNear,towerPassenger} from './tower-cargo.js'
import {automaticLanding,cargoSlots,ferryStats,ferryUpgrade} from './cargo.js'
import {frigates,frigateStatsFor} from './navy.js'
import {ferryLabels,ferryQueue} from './ferry-labels.js'
import {hunterOrder,hunters} from './submarine.js'
import {frigateLabels,frigateQueue} from './frigate-labels.js'
import {canTurnSite,fieldMinimum,fieldReach,gateStatus,runwaySite,runwayDimensions} from './construction.js'
import {metalPrice,shiftPrice} from './metallurgy.js'
import {operationalDock,repairCoverage} from './shipyard.js'
import {buildBlock,launchHint,productionQueue,productionButtons,metallurgyHint} from './production-hud.js'
import {memberPanel} from './members.js'
import {flightMessages,flightPanel,flightSummary,flightButtons,canDispatch} from './flight-hud.js'
import {actionArt,actionHelp} from './action-art.js'
import {sightButton} from './occlusion.js'
import {teamSignals} from './signals.js'
import {matchHud,idleCitizen,skyButton} from './hud.js'
import {messageHistory} from './message-history.js'
import {playMission} from './campaign.js'
import {gameAudio} from './audio.js'
import {receiveStates,stateCodec} from './state-stream.js'
import {bindings,gameKey,setupControls,shortcut,minimapPoint} from './controls.js'
import {attributes,line,levels,quote,combatValue} from './attributes.js'
import {kernel} from './kernel.js'
import {hasRiver,hasWater,isGenerated,worldSize,boatPoint} from './terrain-rules.js'
import {ferryBlock,motorOrderBlock} from './shore-sites.js'
import {landscapes} from './map-labels.js'
import {orderPacket} from './protocol.js'
import {playback} from './playback.js'
import {buildingHealth,isBuilding,sightBonus,entitySight} from './building-stats.js'
import {formations} from './formations.js'
import {selectedBehaviour,behaviourPicker,tacticalPicker,automaticLabel} from './behaviour-ui.js'
import {selectedFormation,marchSlots} from './march.js'
import {moraleZones,moraleFor,within} from './morale.js'
import {forts,fortLatest,fortAvailable,fortSupported,fortEffect,fortRank,towerRange,towerAttack} from './forts.js'
import {wonders,wonderTypes} from './wonders.js'
import {portrait as wonderPortrait,portraitId,hunterLabels,hunterQueue} from './portraits.js'
import {buildPrice,buildTicks,refund,repairEstimate} from './construction.js'
import {flamingBow,flamingHint} from './flaming.js'
import {camouflageHint,camouflageUnit,camouflageStatus} from './camouflage.js'
import {emissaryHint} from './emissaries.js'
import {insuranceHint} from './insurance.js'
import {civic,isTown,staffCount,marginalBonus,foundation,expansionHint,explorationHint} from './civic.js'
import {population} from './population.js'
import {canConscript} from './conscription.js'
import {healingState,warriors,strategists,isStrategist,warriorRank,canTrainWarrior,nextWarrior} from './warriors.js'
import {catalogue,productionOptions,canBuildRange,canBuildStable} from './army.js'
import {epochs,advancement} from './epochs.js'
import {setupSettings,syncGeneratedMap} from './settings.js'
import {fireClass,wardAt,targetedSpell,statusSpell,hurricaneOf,invocationTarget,invocationStatus,fortitudeDelay,faithHealth,faithLabel,rangeLabel,templeTraining,specialist,specialists,templeRadius,disasters,patterns} from './faith.js'
import {thirdWord,citizenRange,hasBonus,modified,troopTraining,civilianTraining,bonuses,budget,points,presets} from './civilizations.js'
import {medicalRank,careLabel,medicalLabel,spaceDockRepairRank,spaceDockResearch} from './medicine.js'
import {technologies,available,dockLevel,enabled,wardLevel,protectedByUniversity} from './research.js'
import {difficultyLabel,t} from './language.js'
import {teamRoom,outcome,onlineCount} from './team-room.js'
import {friendly} from './diplomacy.js'
import {tributeDialog} from './tribute-ui.js'
import {view} from './view.js'
document.documentElement.dataset.gameStarted='true'
const $=id=>document.getElementById(id)
const canvas=$('world'),lobby=$('lobby')
const params=new URLSearchParams(location.search)
const settings=setupSettings(lobby,params)
const lang=document.documentElement.lang
const solo=params.has('solo')
const showCheats=soloCheats(kind=>send('cheat',{kind,ids:[]}))
const joinObserver=!solo&&params.get('observe')==='1'
const waitForTeams=joinObserver||!solo&&params.get('lobby')==='1'
const teamOption=lobby.querySelector('[name=lobby]'),observerOption=lobby.querySelector('[name=observe]')
teamOption.checked=waitForTeams
observerOption.checked=joinObserver
const locks=$('room-locks'),lockObservers=lobby.querySelector('[name=lockObservers]')
function updateLocks(){
  locks.hidden=!teamOption.checked
  for(const input of locks.querySelectorAll('input,select'))input.disabled=locks.hidden
  observerOption.disabled=!locks.hidden&&lockObservers.checked
  if(locks.hidden||observerOption.disabled)observerOption.checked=false
}
observerOption.onchange=()=>{if(observerOption.checked)teamOption.checked=true;updateLocks()}
teamOption.onchange=lockObservers.onchange=updateLocks
updateLocks()
const room=params.get('room')||(solo?'Allein':'Flusswacht'),count=solo?2:Number(params.get('count')||2)
$('room').textContent=room+' ▾'
lobby.querySelector('[name=room]').value=room
lobby.querySelector('[name=count]').value=count
const soloKey=name=>'earth:solo:'+name
$('solo').onclick=()=>{
  if(!lobby.querySelector('[name=seed]').reportValidity())return
  const url=new URL(location.href)
  for(const key of ['mapType','mapShape','seed','terrainKind','mapSize','mapPlayers'])url.searchParams.delete(key)
  for(const [key,value] of new FormData(lobby.querySelector('form')))url.searchParams.set(key,value)
  url.searchParams.set('room','Solo-'+Date.now().toString(36))
  const picks=teams.soloChoices()
  if(picks)sessionStorage.setItem(soloKey(url.searchParams.get('room')),JSON.stringify(picks))
  url.searchParams.set('solo','1')
  url.searchParams.delete('chapter')
  url.searchParams.delete('story')
  if(!lobby.querySelector('[name=revealMap]').checked)url.searchParams.delete('revealMap')
  url.searchParams.delete('civilizations')
  url.searchParams.delete('lockTeams')
  url.searchParams.delete('lockObservers')
  url.searchParams.delete('lobby')
  url.searchParams.delete('observe')
  location.assign(url)
}
$('cancel').onclick=()=>lobby.close()
let timer
function notice(msg,delay=3000){
  clearTimeout(timer)
  $('notice').textContent=t(msg);$('notice').hidden=!msg
  if(delay)timer=setTimeout(()=>notice('',0),delay)
}
let graphicsLost=false
if(params.has('lite'))$('reload').textContent=t('Erneut versuchen')
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  graphicsLost=true
  $('lost').querySelector('p').textContent=t('Grafikverbindung verloren. Die Partie läuft weiter.')
  $('lost').hidden=false
  $('actions').inert=true
  $('production-queue').inert=true
  $('navigation').inert=true
  $('box').hidden=true
})
canvas.addEventListener('webglcontextrestored',()=>{
  $('lost').querySelector('p').textContent=t('Grafikverbindung wiederhergestellt. Karte wird neu gezeichnet.')
})
function resumeInput(){
  graphicsLost=false
  $('lost').hidden=true
  $('actions').inert=false
  $('production-queue').inert=false
  $('navigation').inert=false
}
$('reload').onclick=()=>{
  const url=new URL(location.href)
  url.searchParams.set('lite','1')
  location.assign(url)
}
const scene=await view(canvas,$('map'),resumeInput).catch(error=>{
  // Startup can fail before the first context loss event or socket join.
  notice('')
  $('lost').querySelector('p').textContent=t('3D-Ansicht konnte nicht starten. WebGL 2 prüfen.')
  $('lost').hidden=false
  $('actions').inert=true
  throw error
})
const sound=gameAudio(t,scene.listener)
const wardLabel=lang==='de'?'Bekehrungsschutz':'Conversion protection'
const wardInfo=radius=>wardLabel+' · '+radius+' m'
const dockInfo=rate=>(lang==='de'?'Schiffsreparatur':'Ship repair')+' · +'+rate+(lang==='de'?' TP/s':' HP/s')+' · '+kernel.shipyard_radius()+' m'
const names={ferryRefit:'Transportboot aufwerten',refit:'Fischerboot aufwerten',dock:'Hafen',boat:'Fischerboot',fish:'Fischgrund',deer:'Rothirsch',carcass:'Hirschkadaver',university:'Universität',hospital:'Hospital',house:'Wohnhaus',settlement:'Siedlung',capital:'Hauptstadt',archery:'Bogenschießplatz',granary:'Kornspeicher',farm:'Feld',villager:'Bürger',soldier:'Speerträger',town:'Stadtzentrum',barracks:'Kaserne',tree:'Baum',berries:'Beeren',gold:'Gold',iron:'Eisen',stone:'Stein',food:'Nahrung',wood:'Holz',advance:'Bronzezeit',research:'Handaxt'}
for(const key of Object.keys(names))names[key]=t(names[key])
for(const hull of [...frigateLabels,...ferryLabels,...hunterLabels])names[hull.id]=hull[lang]
names.forage=lang==='de'?'Jagd und Sammeln':'Hunting and gathering'
for(const kind of wonderTypes)names[kind]=wonders[kind][lang==='de'?2:3]
Object.assign(names,lang==='de'?{wall:'Mauer',gate:'Tor',tower:'Wachturm'}:{wall:'Wall',gate:'Gate',tower:'Watchtower'})
names.airfield=lang==='de'?'Flugplatz':'Airfield'
const airfieldHint=lang==='de'?'Auf freiem Land bauen · Flugzeuge noch nicht verfügbar':'Build on open land · Aircraft not yet available'
names.navalYard=lang==='de'?'Marinewerft':'Naval yard'
const yardStatus=revision=>revision>=2?t('U-Boote bauen und aufwerten'):t('U-Boote noch nicht verfügbar')
const yardHint=revision=>t('Am Ufer mit freier Ausfahrt bauen')+' · '+yardStatus(revision)
names.stable=lang==='de'?'Stall':'Stable'
names.siege=lang==='de'?'Belagerungswerkstatt':'Siege Workshop'
names.temple=lang==='de'?'Tempel':'Temple'
for(const [kind,unit] of Object.entries(specialists))names[kind]=unit[lang]
names.quake=lang==='de'?'Erdbeben':'Earthquake'
names.storm=lang==='de'?'Sturm':'Storm'
for(const tech of technologies)names[tech.id]=tech[lang]
const marchLabels={
  short:'Kurze Linie',long:'Lange Linie',loose:'Lockere Linie',staggered:'Versetzte Linie',
  deep:'Tiefer Keil',shallow:'Flacher Keil',circle:'Kreis nach vorn',outward:'Kreis nach außen'
}
const errors={
  flare:lang==='de'?'Signal momentan nicht möglich':'Signal unavailable right now',
  power:lang==='de'?'Zu wenig Energie':'Insufficient energy',
  conscriptTarget:lang==='de'?'Eigenen Bürger ohne Ladung in Reichweite wählen':'Choose your own citizen in range without cargo',
  healTarget:lang==='de'?'Verwundete eigene oder verbündete Landeinheit wählen':'Choose a wounded friendly land unit',
  cryTarget:lang==='de'?'Feindliche Landeinheit in Reichweite wählen':'Choose an enemy land unit in range',
  recovering:lang==='de'?'Erholung läuft':'Still recovering',
  conversion:lang==='de'?'Ziel, Reichweite, Schutz und freie Plätze prüfen':'Check target, range, protection and free population',
  civilization:lang==='de'?'Zivilisationswahl ungültig oder gesperrt':'Civilization choice invalid or locked',
  hold:lang==='de'?'Transport anhalten und freie Plätze prüfen':'Stop the transport and check available slots',
  towerReach:lang==='de'?'Freie Fläche bis 4 m vom Turm wählen':'Choose clear ground within 4 m of the tower',
  beach:'Freies Ufer auf derselben Seite in höchstens 6 m Entfernung wählen',
  fishingBerth:'Kein Fischerboot-Liegeplatz an diesem Hafen',
  berth:'Kein Motorboot-Liegeplatz an diesem Hafen',
  hunterBerth:'Kein Platz für ein U-Boot an dieser Werft',
  warshipBerth:'Kein Kriegsschiffliegeplatz an diesem Hafen',
  ferryBerth:'Kein Transportliegeplatz an diesem Hafen',
  berthQueue:'Zuerst Fischerboote an Häfen ohne Motorboot-Liegeplatz fertigstellen oder abbrechen',
  shore:'Gebäude am Flussufer mit freier Ausfahrt platzieren',
  water:'Schiffbares Wasser auf derselben Seite der Brücke wählen',
  diplomacy:lang==='de'?'Bündnisänderung abgelehnt.':'Diplomacy change rejected.',
  tribute:'Tribut abgelehnt.',
  slot:'Platzänderung abgelehnt.',observe:'Rollenwechsel abgelehnt.',participants:'Mindestens zwei Personen müssen teilnehmen.',
  lobby:'Die Partie hat noch nicht begonnen.',team:'Teamwahl ungültig.',
  opponents:'Mindestens zwei gegnerische Teams bilden.',ready:'Bereitschaft konnte nicht geändert werden.',
  start:'Nur Spieler 1 kann starten, wenn alle bereit sind.',chat:'Nachricht konnte nicht gesendet werden.',
  staffFull:'Gebäude vollständig besetzt',site:'Ungeeignetes Gebäude',targetClass:'Keine geeignete Waffe für dieses Ziel',miners:'Maximal sechs Bergleute je Mine',granary:'Freier Kornspeicher in der Nähe erforderlich',epoch:'Forschung nicht verfügbar',target:'Ziel außer Sicht',ownership:'Eigene Einheit wählen',population:'Bevölkerungsgrenze erreicht',queue:'Warteschlange voll',occupied:'Bauplatz belegt',resources:'Rohstoffe fehlen',prerequisite:'Weitere fertige Kasernen erforderlich',position:'Ziel nicht erreichbar',villager:'Bitte nur Bürger auswählen',queued:'Bereits in Auftrag gegeben',unit:'Zuerst eine Einheit wählen'}
let landingShip=null
let game,player,ws,seq=0,ids=[],rallySite=null,building=false,previous='',start,focused=false
setupControls(t,()=>{
  previous=''
  if(game)refresh()
})
const journal=messageHistory(lang,()=>game?.tick??0)
const teams=teamRoom(room,packet=>{
  if(ws.readyState!==WebSocket.OPEN)return notice('Warte auf Verbindung')
  ws.send(JSON.stringify(packet))
  return true
},()=>send('resign'),solo,journal,scene.previewCitizens)
// The solo button uses teams.soloChoices, available after the renderer starts.
$('room').onclick=()=>lobby.showModal()
$('room').disabled=false
$('controls-open').disabled=false
actionHelp($('actions'),$('action-help'))
const showQueue=productionQueue($('production-queue'),lang)
const productionDeck=productionButtons(reason=>t(errors[reason]),names,lang)
let flightTarget=null,updateFlights=null
// Mirror the active map order, including re-selection after an invalid target.
// Rebuilt buttons carry no old DOM state. A flight order belongs to one plane.
function markTarget(){
  const actions=$('actions')
  actions.querySelector('[aria-current]')?.removeAttribute('aria-current')
  const kind=flightTarget?'dispatch':rallySite?'rally':building
  if(!kind)return
  const command=kind==='settlement'?foundation(game,player):
    Object.hasOwn(forts,kind)?'forts':wonderTypes.includes(kind)?'wonders':kind
  const plane=flightTarget?'[data-plane="'+flightTarget.id+'"]':''
  actions.querySelector('[data-command="'+command+'"]'+plane)?.setAttribute('aria-current','true')
}
function setTarget(kind){
  building=kind
  markTarget()
}
function setRally(site){
  rallySite=site
  markTarget()
}
function aimFlight(base,id){
  if(base===null){
    if(flightTarget)notice('')
    flightTarget=null
    markTarget()
    return
  }
  signals.cancel()
  flightTarget={base,id}
  markTarget()
  notice((lang==='de'?'Jäger #':'Fighter #')+(id+1)+(lang==='de'?' · Patrouillenziel anklicken · Esc zum Abbrechen':' · Click patrol destination · Esc to cancel'),0)
}
const metalLabels=[]
if(scene)sightButton($('sight-mode'),lang,scene.sightMode)
const signals=teamSignals({lang,scene,sound,notice,
  prepare(){
    aimFlight(null)
    cancelLanding()
    endGesture()
    setTarget(false)
    setRally(null)
    scene.preview(null)
  },
  send(packet){
    if(ws?.readyState===WebSocket.OPEN&&!replay.active()&&!graphicsLost&&!scene.contextLost())ws.send(JSON.stringify(packet))
  },
})
const heritage=$('heritage-open')
const heritageLabel=lang==='de'?'Zivilisation':'Civilization'
heritage.title=heritageLabel
heritage.setAttribute('aria-label',heritageLabel)
$('heritage-close').textContent=lang==='de'?'Schließen':'Close'
heritage.onclick=()=>{
  const civ=game?.players[player]?.civilization
  if(!civ||observer()||replay.active())return
  const {mask,profile,preset}=civ
  const label=preset?presets[profile][preset-1][lang==='de'?0:1]:heritageLabel
  $('heritage-title').textContent=label+' · '+profile
  $('heritage-summary').textContent=points(mask)+' / '+budget+(lang==='de'?' Punkte':' points')
  const metallurgy=$('heritage-metallurgy')
  metallurgy.hidden=game.players[player].metallurgy!==1
  metallurgy.textContent=metallurgy.hidden?'':metallurgyHint(lang)
  const mining=$('heritage-mining')
  mining.hidden=siteLimit(game,player,false)!==7
  mining.textContent=mining.hidden?'':miningHint(lang)
  const flaming=$('heritage-flaming')
  flaming.hidden=game.players[player].flaming!==1
  flaming.textContent=flaming.hidden?'':flamingHint(lang)
  const camouflage=$('heritage-camouflage')
  camouflage.hidden=game.players[player].camouflage!==1
  camouflage.textContent=camouflage.hidden?'':camouflageHint(lang)
  const emissaries=$('heritage-emissaries')
  emissaries.hidden=game.players[player].emissaries!==1
  emissaries.textContent=emissaries.hidden?'':emissaryHint(lang)
  const insurance=$('heritage-insurance')
  insurance.hidden=game.players[player].insurance!==1
  insurance.textContent=insurance.hidden?'':insuranceHint(lang)
  const exploration=$('heritage-exploration')
  exploration.hidden=game.players[player].exploration!==1
  exploration.textContent=exploration.hidden?'':explorationHint(lang)
  const recon=$('heritage-recon')
  recon.hidden=game.players[player].recon!==1
  recon.textContent=recon.hidden?'':reconHint(lang)
  const palisades=$('heritage-palisades')
  palisades.hidden=game.players[player].palisades!==1
  palisades.textContent=palisades.hidden?'':palisadesHint(lang)
  const expansion=$('heritage-expansion')
  expansion.hidden=foundation(game,player)!=='town'
  expansion.textContent=expansion.hidden?'':expansionHint(lang)
  const rows=$('heritage-bonuses')
  rows.replaceChildren()
  for(const bonus of bonuses){
    if(!hasBonus(mask,bonus.id))continue
    const name=document.createElement('dt'),effect=document.createElement('dd')
    name.textContent=bonus[lang]
    effect.textContent=(bonus.discount?'−':'+')+bonus.percent+' %'
    rows.append(name,effect)
  }
  $('heritage').showModal()
}
const tributes=tributeDialog(names,(gifts,mask)=>mask===undefined?send('tribute',{ids:undefined,gifts}):
  send('diplomacy',{ids:undefined,version:1,mask,gifts}),notice,journal)
function centerTown(base,settings){
  if(isGenerated(settings))scene.center.set(base.x,0,base.z)
  else if(settings.mapType==='plains')scene.center.set(base.x*.94,0,base.z*.94)
  else scene.center.set(base.x+2,0,base.z*.78)
}
let result=null
// Replays display durations in recorded game time, even while paused.
const showAge=ageProgress((de,en)=>lang==='de'?de:en)
const displayRate=()=>result?1:matchRate(game)
const duration=ticks=>elapsedSeconds(ticks,displayRate()).toLocaleString(lang)
const remaining=ticks=>remainingSeconds(ticks,displayRate())
const replay=playback({
  language:lang,
  send(packet){
    if(ws?.readyState!==WebSocket.OPEN)return false
    ws.send(JSON.stringify(packet))
    return true
  },
  show(frame,speed){
    cancelLanding()
    signals.hide()
    scene.playbackTime(frame.tick,speed)
    if(!result){
      result={game,ids,center:scene.center.clone(),status:$('status').textContent}
      endGesture()
      notice('')
      const base=frame.entities.find(e=>e.owner===player&&isTown(e.type))
      ids=base?[base.id]:[]
      if(base)centerTown(base,frame.settings)
      $('status').textContent=lang==='en'?'Replay · Player '+(player+1):'Wiederholung · Spieler '+(player+1)
      scene.reset()
    }else if(frame.tick<game.tick||frame.tick>game.tick+1)scene.reset()
    game=frame
    refresh()
  },
  restore(){
    if(!result)return
    scene.reset()
    scene.playbackTime()
    scene.center.copy(result.center)
    game=result.game
    ids=result.ids
    $('status').textContent=result.status
    result=null
    previous=''
    refresh()
    notice(outcome(game,player),0)
  }
})
function observer(){
  return game?.roles?.[player]==='observer'
}
function answer(action,actors=ids){
  if(!game||observer()||replay.active()||game.winner!=null||!actors?.length)return
  const unit=game.entities.find(e=>e.id===actors[0]&&e.owner===player&&e.hp>0)
  if(unit)sound.respond(action,unit.type,game.players[player]?.epoch)
}
function send(type,extra={}){
  if(replay.active()||graphicsLost||scene.contextLost()||observer()||game?.winner!=null||$('waiting').open||game?.players[player]?.resigned)return
  if(ws.readyState!==1||!game||seq===null)return notice('Warte auf Verbindung')
  ws.send(JSON.stringify(orderPacket(player,game.tick,++seq,{type,ids,...extra})))
  sound.confirm()
  answer(type,extra.ids??ids)
}
const fishingBoat=u=>u.type==='boat'&&!u.transport&&!u.warRaft&&!u.hunter
function showFish(){
  // Resolve the current positions and visibility at click time.
  const source=game.entities.find(u=>u.owner===player&&ids.includes(u.id)&&(u.type==='dock'||fishingBoat(u)))
  if(!source)return
  const distance=e=>Math.hypot(source.x-e.x,source.z-e.z)
  const fish=game.entities.filter(e=>e.type==='fish'&&!e.remembered&&sameArm(e.x,source.x))
    .sort((a,b)=>distance(a)-distance(b))[0]
  if(!fish)return notice('Kein Fischgrund in Sicht')
  scene.center.set(fish.x,0,fish.z)
  if(source.type==='boat')notice('Rechtsklick auf den Fischgrund zum Fischen')
}
function cancelLanding(){
  if(landingShip===null)return
  landingShip=null
  scene.preview(null)
  $('disembark')?.setAttribute('aria-pressed','false')
  notice('')
}
function landAt(point){
  const id=landingShip,carrier=game.entities.find(e=>e.id===id)
  cancelLanding()
  if(!carrier)return
  const tower=isTower(carrier)
  if(!point)return notice(orderError(tower?'towerReach':'beach'))
  send(!tower&&automaticLanding(game.transport)?'land':'disembark',{ids:[id],x:point.x,z:point.z})
}
function stopSelection(){
  cancelLanding()
  if(['cry','heal','conscript','patrol'].includes(building)||disasters.includes(building)){setTarget(false);scene.preview(null);notice('')}
  const units=party()
  for(const boats of [false,true]){
    const group=units.filter(e=>(e.type==='boat')===boats)
    if(group.length)send('stop',{ids:group.map(e=>e.id)})
  }
}
const militarySite=type=>type==='barracks'||type==='archery'||type==='stable'||type==='siege'
const rallySource=type=>isTown(type)||militarySite(type)
function beginBuild(kind,turn=0){
  signals.cancel()
  setTarget(kind)
  const shore=isGenerated(game.settings)?'Ufer anklicken · Esc zum Abbrechen':'Flussufer anklicken · Esc zum Abbrechen'
  scene.preview(kind==='settlement'?foundation(game,player):kind,player,
    kind==='dock'?limited=>notice(limited?(game.fishing>=6?'Hafen baubar · Kein Liegeplatz für Fischerboote':'Hafen baubar · Kein Liegeplatz für Motorboote'):shore,0):undefined)
  scene.siteTurn(turn)
  if(kind==='navalYard'&&game.submarines===4)return notice(lang==='de'?
    'Ufer anklicken · Der äußere Kreis zeigt den Wendeplatz im Wasser':
    'Click the shore · The outer circle shows turning room in the water',0)
  if(kind==='airfield'&&game.aviation>=2){
    const {length,width}=runwayDimensions(game.aviation)
    const size=length+' × '+width.toLocaleString(lang)+' m · '
    return notice(size+(lang==='de'?
    'Komma und Punkt zum Drehen · Ziehen zum Ausrichten der Piste · Esc zum Abbrechen':
    'Comma and period to rotate · Drag to orient the runway · Esc to cancel'),0)
  }
  if(kind==='wall')return notice(lang==='de'?'Mauer ziehen oder Einzelstück setzen · Esc zum Abbrechen':'Drag a wall or click for one section · Esc to cancel',0)
  notice(kind==='dock'||kind==='navalYard'?shore:lang==='de'?
    'Komma und Punkt zum Drehen · Bauplatz anklicken · Umschalt für weitere Bauten · Esc zum Abbrechen':
    'Comma and period to rotate · Click to build · Shift for more buildings · Esc to cancel',0)
}
function priceLabel(kind,site){
  const revision=game?.forts??fortLatest
  const p=game?.players[player]
  const table=buildPrice(kind,p,revision)
  const time=!site&&buildTicks(kind,p,revision)?' · '+duration(buildTicks(kind,p,revision))+' s':''
  const hp=!site&&hasBonus(p?.civilization?.mask,84)?' · '+buildingHealth(kind,p,revision)+(lang==='de'?' TP':' HP'):''
  return Object.entries(site?shiftPrice(table,site.metalShift):metalPrice(p,table)).filter(([,n])=>n>0).map(([key,n])=>
    (site?refund(site,key,revision,p):n)+' '+names[key]).join(' + ')+hp+time
}
function towerStats(p){
  const rank=fortRank(p),revision=game.forts??fortLatest
  const range=towerRange(revision,rank,p).toLocaleString(lang)
  const damage=towerAttack(revision,rank,p)
  return lang==='de'?`Schaden ${damage} · Reichweite ${range} m`:`Damage ${damage} · Range ${range} m`
}
function updateStructureCard(button,kind,p){
  const revision=game.forts??fortLatest
  const price=metalPrice(p,buildPrice(kind,p,revision))
  const block=buildBlock(p,buildPrice(kind,p,revision))
  const missing=block?.missing?.map(key=>Math.ceil(price[key]-p[key])+' '+names[key])
  const reason=block?[t(errors[block.reason]),missing?.join(' + ')].filter(Boolean).join(' · '):''
  const small=button.querySelector('small')
  small.textContent=priceLabel(kind)
  small.dataset.reason=reason
  button.disabled=!!block
  button.dataset.blocked=block?.reason??''
  button.title=reason
  button.setAttribute('aria-description',reason)
}
function chooseStructure(defence=false){
  const descriptions={
    wall:['Ziehen für mehrere Stücke · Preis pro Stück','Drag for several sections · Price per section'],
    gate:['Durchgang für Verbündete','Passage for allies']
  }
  const de=lang==='de',cards=$('wonder-cards')
  const {wonderTarget,wonderSeconds}=game.settings
  $('wonder-heading').textContent=de?'Weltwunder':'Wonders'
  $('wonder-close').textContent=de?'Schließen':'Close'
  $('wonder-rule').textContent=wonderTarget?
    (de?'Zum Sieg halten · ':'Hold for victory · ')+wonderTarget+(de?' Wunder · ':' wonders · ')+wonderSeconds/60+' min':
    (de?'Wundersieg aus · Wirkungen bleiben aktiv':'Wonder victory off · Powers remain active')
  if(defence){
    $('wonder-heading').textContent=de?'Befestigungen':'Fortifications'
    $('wonder-rule').textContent=de?'Mauern und Tore ab der Kupferzeit':'Walls and gates from the Copper Age'
  }
  cards.replaceChildren()
  const owner=game.players[player]
  for(const kind of defence?Object.keys(forts):wonderTypes){
    if(defence&&!fortAvailable(kind,owner.epoch,game.forts))continue
    const button=document.createElement('button')
    button.dataset[defence?'fort':'wonder']=kind
    const name=document.createElement('b'),effect=document.createElement('span'),price=document.createElement('small')
    name.textContent=names[kind]
    effect.textContent=kind==='tower'?towerStats(owner):
      defence?descriptions[kind][de?0:1]:wonders[kind][de?4:5]
    button.append(name,effect,price)
    updateStructureCard(button,kind,owner)
    button.style.setProperty('--art',wonderPortrait(kind))
    button.onclick=()=>{$('wonder-picker').close();beginBuild(kind)}
    cards.append(button)
  }
  $('wonder-picker').showModal()
}
function showWonderClocks(){
  const clock=$('wonder-clock')
  clock.hidden=!game.wonderClocks?.length||game.winner!=null
  if(clock.hidden)return
  clock.textContent=game.wonderClocks.map(({members,elapsed})=>{
    const owners=game.players.flatMap((_,i)=>members&(1<<i)?[i+1]:[])
    const seconds=game.settings.wonderSeconds-Math.floor(elapsed/10)
    return (lang==='de'?'Wundersieg · Spieler ':'Wonder victory · Player ')+owners.join(' + ')+
      ' · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  }).join('   /   ')
}
function allied(owner){
  return owner>=0&&owner!==player&&friendly(game,player,owner)
}
const attrLabels=lang==='de'?
  ['Angriff','Lebenspunkte','Tempo','Reichweite','Schlagschutz','Pfeilschutz','Stichschutz']:
  ['Attack','Hit points','Speed','Range','Shock armour','Arrow armour','Pierce armour']
function hunterStatsFor(player,level){
  const hull=hunters[level]
  const bow=game.submarines===4?kernel.hunter_bow(level):0
  return {...hull,range:hull.range+bow,sight:hull.sight+bow,speed:kernel.civ_ferry(thirdWord(player?.civilization?.mask),2,hull.speed)}
}
function shipStats(ship){
  return t('Angriff')+' '+ship.attack+' · '+t('Reichweite')+' '+ship.range.toLocaleString(lang)+' m'
}
function shipHelp(ship,ticks){
  return '♥ '+ship.hp+' · '+shipStats(ship)+' · '+t('Sichtweite')+' '+ship.sight.toLocaleString(lang)+
    ' m · '+(ship.speed/20).toLocaleString(lang)+' m/s · '+t('Nachladen')+' '+
    (ship.reload/10).toLocaleString(lang)+' s · '+t('Dauer')+' '+duration(ticks)+' s'
}
function stats(owner,u,n){
  if(u.gear==='siege-tower')return kernel.siege_tower_capacity(u.object)+
    (lang==='de'?' Plätze · Infanterie und Bürger über Mauern bringen':' slots · Carry infantry and citizens over walls')
  const attack=combatValue(owner,u,n,0,u.attack)
  const range=kernel.weapon_range(combatValue(owner,u,n,3,u.range))
  const summary=t('Angriff')+' '+attack+' · '+t('Reichweite')+' '+Number(range.toFixed(3))+' m'
  if(u.id!=='war-elephant'||game.stable!==3)return summary
  const radius=kernel.trample_radius(game.stable).toLocaleString(lang)
  return summary+(lang==='de'?
    ' · Trampelschaden im Umkreis von '+radius+' m um den Elefanten trifft auch Verbündete. Eigene Truppen und Gebäude sind sicher.':
    ' · Trample damage within '+radius+' m of the elephant also hits allies. Your troops and buildings are safe.')
}
function repairSummary(site,workers){
  if(site?.owner!==player||!site.queue||site.remembered||observer()||replay.active())return ''
  const rows=repairEstimate(site,workers,game.players[player],game.forts)
  if(!rows.length)return ''
  const amount=field=>rows.filter(r=>r[field]).map(r=>r[field]+' '+t(names[r.key])).join(' + ')
  const needed=amount('required'),missing=amount('shortfall')
  const title=lang==='de'?'Reparatur mit '+workers+' Bürger'+(workers===1?'':'n'):
    'Repair with '+workers+' citizen'+(workers===1?'':'s')
  const detail=needed?(lang==='de'?'Mindestvorrat ':'Minimum stock ')+needed+
    (lang==='de'?' · Abzug ':' · Spent ')+(amount('charge')||'0'):
    (lang==='de'?'Kein Material nötig':'No materials needed')
  return {text:[title,detail,missing&&(lang==='de'?'Fehlt ':'Missing ')+missing].filter(Boolean).join('\n'),missing}
}
function selectionInfo(e,p,zones,job,jobName,progress){
  $('info').textContent=!e?t('Einheiten anklicken oder Auswahlrahmen ziehen'):(e.owner<0&&e.type!=='deer'?t('Vorrat')+' ':'♥ ')+e.hp+' / '+e.maxHp+
    (e.buildLeft?' · '+t('Bau')+' '+Math.floor(100*(1-e.buildLeft/e.buildTotal))+' %':job?' · '+jobName+' · '+(launchHint(job,lang)||remaining(job.left)+' s'):'')
  progress.hidden=!(job?.total>0||e?.buildLeft>0)
  if(!progress.hidden){
    progress.setAttribute('aria-label',jobName??t('Bau'))
    progress.max=job?.total??e.buildTotal
    progress.value=progress.max-(job?.left??e.buildLeft)
  }
  if(e?.type==='villager'&&e.owner===player&&game.ballistics===2)
    $('info').textContent+=' · '+t('Reichweite')+' '+citizenRange(p).toLocaleString(lang)+' m'
  if(e?.type==='tower'&&e.owner===player&&fortSupported(game.forts))
    $('info').textContent+=' · '+towerStats(p)
  if(e?.owner===player){
    const mounted=reconSight(e,p,game.tick)
    if(mounted)$('info').textContent+=' · '+t('Sichtweite')+' '+mounted+' m'
    const bonus=palisadesArmor(game,e)
    if(bonus)$('info').textContent+=' · '+palisadesLabel(lang,bonus)
  }
  if(game.airDefense===1&&e?.unit==='stinger'&&e.owner===player)
    $('info').textContent+=lang==='de'?' · Automatische Luftabwehr im Stand':' · Automatic air defense while stationary'
  if(!(game.aviation>=2)&&e?.type==='airfield'&&e.owner===player&&!e.buildLeft)
    $('info').textContent+=lang==='de'?' · Flugzeuge noch nicht verfügbar':' · Aircraft not yet available'
  if(e?.type==='navalYard'&&e.owner===player&&!e.buildLeft)
    $('info').textContent+=' · '+yardStatus(game.submarines)
  if(game.shipyard&&e?.owner===player&&operationalDock(e))
    $('info').textContent+=' · '+dockInfo(kernel.shipyard_rate(dockLevel(p)))
  if(e?.owner===player&&repairCoverage(game,e)){
    const damaged=e.hp<e.maxHp
    $('info').textContent+=' · '+(lang==='de'?
      (damaged?'Im Reparaturbereich · beschädigt':'Im Reparaturbereich'):
      (damaged?'In repair range · damaged':'In repair range'))
  }
  if(e&&isTower(e)&&e.owner===player){
    const count=e.passengers?.length??0
    const hint=count?(lang==='de'?'Ausladen bis 4 m':'Unload within 4 m'):
      (lang==='de'?'Infanterie oder Bürger bis 3 m auswählen und Turm rechts anklicken':'Select infantry or citizens within 3 m and right-click the tower')
    $('info').textContent+=' · '+t('Passagiere')+' '+count+'/'+towerCapacity(e)+' · '+hint
  }else if(e?.transport&&e.owner===player){
    const slots=cargoSlots(game,e.passengers)
    const label=game.transport>=3?(lang==='de'?'Plätze':'Slots'):t('Passagiere')
    $('info').textContent+=' · '+label+' '+slots+'/'+ferryStats(game,player).slots
    if(slots!==e.passengers.length)$('info').textContent+=' · '+t('Passagiere')+' '+e.passengers.length
    if(e.order?.type==='land'){
      const label=lang==='de'?'Uferanfahrt':'Approaching shore'
      $('info').textContent+=' · '+label+' ('+e.order.x.toFixed(1)+', '+e.order.z.toFixed(1)+')'
    }else $('info').textContent+=' · '+t(e.passengers.length?'Rechtsklick auf freies Ufer zum Anlanden':'Einheiten am Ufer auswählen und Boot rechts anklicken')
  }else if(e?.warRaft||e?.hunter){
    const ship=e.hunter?hunterStatsFor(game.players[e.owner],e.hunterLevel??0):frigateStatsFor(game.players[e.owner],e.frigateLevel??0)
    $('info').textContent+=' · '+shipStats(ship)+' · '+(ship.speed/20).toLocaleString(lang)+' m/s'
    if(e.owner===player)$('info').textContent+=' · '+t('Rechtsklick auf ein feindliches Boot zum Angriff')
  }else if(e?.type==='boat'&&e.owner===player){
    $('info').textContent+=' · '+t('Ladung')+' '+(e.load??0)+'/'+kernel.boat_capacity()+' '+names.food
    if(e.order?.type==='gather'||e.order?.type==='unload'){
      const returning=e.order.returning||e.load&&!game.entities.some(s=>s.id===e.order.target)
      const dock=returning&&game.entities.some(d=>d.type==='dock'&&d.owner===player&&!d.buildLeft&&sameArm(d.x,e.x))
      $('info').textContent+=' · '+t(!returning?'Fischfang':dock?'Rückfahrt':'Wartet auf Hafen')
    }
  }
  if(e?.burning)$('info').textContent+=(lang==='de'?' · Brand ':' · Burning ')+remaining(e.burning)+' s'
  if(e?.affliction)$('info').textContent+=' · '+spellNames[e.affliction.kind][lang]+' '+remaining(e.affliction.left)+' s'
  if(e?.type==='carcass'){
    const seconds=remaining(e.born+kernel.deer_lifetime()-game.tick)
    $('info').textContent+=' · '+t('Verdirbt in')+' '+seconds+' s'
  }
  if(e?.owner>=0&&e.owner!==player&&game.teams){
    if(!observer())$('info').textContent+=' · '+t(allied(e.owner)?'Verbündet':'Feindlich')
    $('info').textContent+=' · '+t(game.roles?.[e.owner]==='computer'?'Computer':'Spieler')+' '+(e.owner+1)+' · Team '+(game.teams[e.owner]+1)
  }
  if(e?.owner===player&&e.buildLeft)$('info').textContent+=' · '+t('Rückzahlung')+' '+priceLabel(e.type,e)
  if(e?.order?.type==='build')$('info').textContent+=' · '+t('Bauaufträge')+' '+(1+(e.order.pending?.length??0))
  if(e?.order?.automatic&&e.behaviour){
    $('info').textContent+=' · '+automaticLabel(e.behaviour,lang)
  }else if(e?.order?.type==='move'){
    const mode=e.order.guard?'Bewachen':e.order.patrol?'Patrouille':e.order.engage?'Vorrücken':'Wegpunkte'
    $('info').textContent+=' · '+t(mode)+(e.order.guard?'':' '+(1+(e.order.waypoints?.length??0)))
  }
  if(e?.order?.type==='repair')$('info').textContent+=' · '+t('Reparatur')
  if(e?.owner===player&&civic[e.type]&&!e.buildLeft){
    const spec=civic[e.type]
    const title=e.type==='granary'?'Feldertrag':'Bergbauertrag'
    $('info').textContent+=' · '+t('Besetzung')+' '+staffCount(e)+'/'+spec.max+
      (spec.next?' → '+names[spec.next]:'')+' · '+t(title)+' +'+marginalBonus(e)/10+' %'
  }
  if(e?.owner===player&&!e.buildLeft){
    if(p.camouflage===1&&camouflageUnit(e))$('info').textContent+=' · '+camouflageStatus(lang,e)
    if(isBuilding(e.type))$('info').textContent+=' · '+t('Sichtweite')+' '+entitySight(e,sightBonus(p),game.forts,p)
    if(e.type==='granary'){
      const count=game.entities.filter(f=>f.granary===e.id).length
      const range=[fieldMinimum(e,game.housing),fieldReach(e,game.housing)].map(m=>m.toLocaleString(lang)).join('–')
      $('info').textContent+=(lang==='de'?' · Felder ':' · Fields ')+count+'/8 · '+range+' m'
    }
    if(e.type==='temple')$('info').textContent+=(lang==='de'?' · Schutzradius ':' · Protection radius ')+templeRadius(p)+' m'
    if(specialist(e.type)){
      $('info').textContent+=' · '+t('Reichweite')+' '+rangeLabel(p,e.type)
      if(e.type==='prophet')$('info').textContent+=(lang==='de'?' · Energie ':' · Energy ')+e.power+'/100'
      if(e.order?.type==='invoke'||e.order?.type==='convert')
        $('info').textContent+=(lang==='de'?' · Wirkt in ':' · Casting ')+elapsedSeconds(e.order.left,displayRate()).toFixed(1)+' s'
      else if(e.cooldown)$('info').textContent+=(lang==='de'?' · Erholung ':' · Recovery ')+remaining(e.cooldown)+' s'
      else if(e.type==='priest')$('info').textContent+=(lang==='de'?' · Gegner rechts anklicken':' · Right-click an enemy')
    }
    if(game.medicine&&e.type==='hospital'){
      $('info').textContent+=' · '+careLabel(medicalRank(p,'healing'),lang,game.housing>=3)
      if(spaceDockRepairRank(p))$('info').textContent+=' · '+medicalLabel(spaceDockResearch[0],lang,p)
    }
    if(game.ward&&e.type==='university')$('info').textContent+=' · '+wardInfo(kernel.ward_radius(wardLevel(p)))
    if(e.type==='soldier'&&protectedByUniversity(game,e))$('info').textContent+=' · '+wardLabel
    const zone=zones.find(z=>z.id===e.id)
    if(isStrategist(e.unit))$('info').textContent+=' · '+(lang==='de'?'Heilung':'Healing')+' +25 / 3 s · '+kernel.strategist_radius()+' m'
    if(e.shaken)$('info').textContent+=(lang==='de'?' · Demoralisiert ':' · Demoralised ')+elapsedSeconds(e.shaken,displayRate()).toFixed(1)+' s'
    if(e.order?.type==='heal')$('info').textContent+=(lang==='de'?' · Heilen #':' · Healing #')+e.order.target
    if(e.cryWait)$('info').textContent+=' · '+t('Schlachtruf')+' '+elapsedSeconds(e.cryWait,displayRate()).toFixed(1)+' s'
    if(zone?.warrior)$('info').textContent+=' · '+(lang==='de'?'Führungsradius':'Leadership radius')+' '+zone.radius+' m'
    else if(zone)$('info').textContent+=' · '+t('Moral')+' '+zone.level+'/'+zone.limit+' · '+t('Häuser')+' '+zone.houses
    if(e.type==='house')$('info').textContent+=' · '+t('Zentren in Reichweite')+' '+zones.filter(z=>within(z,e)).length
    if(e.type==='soldier'||e.type==='villager')$('info').textContent+=' · '+t('Moral')+' '+moraleFor(zones,e)
  }
}
const invocationButtons=new Map()
const spellNames={
  storm:{de:'Feuersturm',en:'Firestorm'},hurricane:{de:'Hurrikan',en:'Hurricane'},
  volcano:{de:'Vulkan',en:'Volcano'},malaria:{de:'Malaria',en:'Malaria'},plague:{de:'Pest',en:'Plague'}
}
const spellHints={
  storm:{de:'Gebäude und Schiffe',en:'Buildings and ships'},
  quake:{de:'Bauwerke an Land',en:'Structures on land'},
  hurricane:{de:'Schiffe auf dem Wasser',en:'Ships on water'},
  volcano:{de:'Feuerbälle auf Land und Wasser',en:'Fireballs on land and water'},
  malaria:{de:'Gruppe an Land · Mindestens 1 TP verbleibt',en:'Land group · Leaves at least 1 HP'},
  plague:{de:'Eine Landtruppe · Ansteckend',en:'One land unit · Contagious'}
}
function refreshInvocations(player,unit){
  if(!invocationButtons.size)return
  const researchLeft=fortitudeDelay(game,unit.owner)
  for(const [kind,button] of invocationButtons){
    const binding=shortcut(kind,t)
    if(button.dataset.shortcut!==binding){
      button.dataset.shortcut=binding
      button.toggleAttribute('data-wide-key',binding.length>2)
    }
    const key=' · '+binding
    if(kind==='hurricane'&&hurricaneOf(game,unit)){
      button.title=(lang==='de'?'Freie Wasserstrecke wählen · Keine Energiekosten':'Choose a clear water course · No energy cost')+key
      button.setAttribute('aria-description',button.title)
      button.disabled=false
      continue
    }
    const {wait,reason,title:details}=invocationStatus(player,unit,kind,game.tick,lang,researchLeft,displayRate())
    const title=(game.faith>=3?details+' · '+spellHints[kind][lang]+
      (lang==='de'?' · Auch eigene und verbündete Ziele':' · Includes own and allied targets'):details)+key
    if(button.title===title)continue
    button.title=title
    button.setAttribute('aria-description',title)
    const label=button.firstElementChild
    label.dataset.reason=reason
    if(wait)label.dataset.recovery=remaining(wait)+' s'
    else delete label.dataset.recovery
    button.disabled=wait>0
  }
}
function refresh(){
  const p=game.players[player]
  const selectedIds=ids.length?new Set(ids):null
  const units=[]
  if(selectedIds){
    for(const e of game.entities){
      if(selectedIds.has(e.id)){
        units.push(e)
        if(units.length===selectedIds.size)break
      }
    }
  }
  if(rallySite&&(units.length!==1||units[0].id!==rallySite)){setRally(null);notice('')}
  if(building&&(!units.length||units.some(e=>e.owner!==player||(building==='flaming'?!flamingBow(p,e):building==='conscript'?units.length!==1||game.mission?.consul!==e.id:(building==='cry'||building==='heal')?units.length!==1||!isStrategist(e.unit):disasters.includes(building)?
    units.length!==1||e.type!=='prophet':e.type!=='villager'&&(building!=='patrol'||e.type!=='soldier'&&!specialist(e.type)))))){
    setTarget(false);scene.preview(null);notice('')
  }
  ids=units.map(e=>e.id)
  heritage.hidden=observer()||replay.active()||!game.players[player]?.civilization
  if(heritage.hidden&&$('heritage').open)$('heritage').close()
  updateHud(game,player,units,groups,observer())
  const dynamicLimit=game.staticCount?game.entities.length-game.staticCount:game.entities.length
  const zones=observer()?[]:moraleZones(game.entities.slice(0,dynamicLimit).filter(e=>e.owner===player),game.settings.moraleMode)
  showCheats(solo&&!mission.scenario&&!observer()&&!replay.active()&&game.winner==null,game.players[player]?.fastBuild)
  // The first sync builds the terrain and starts continuous rendering.
  if(!$('waiting').open)scene.sync(game,ids,zones)
  const e=units[0],job=e?.queue?.[0]
  const flight=units.length===1&&e.owner===player&&!observer()&&!replay.active()&&game.winner==null&&!p.resigned?
    flightPanel(game,e,displayRate()):null
  if(flightTarget&&(flight?.base!==flightTarget.base||!canDispatch(flight,flightTarget.id)))aimFlight(null)
  const next=advancement(p,game.settings)
  const {byId}=catalogue(game.settings.profile)
  const unit=byId.get(e?.unit)
  updateMembers(units,player,u=>byId.get(u.unit)?.[lang]??names[u.type==='boat'?portraitId(u):u.type])
  const tower=e&&isTower(e)
  const loaded=units.length===1&&e.owner===player&&(tower||e.transport)&&e.passengers?.length>0
  const canLand=loaded&&kernel.transport_can_land(e.passengers.length,!!e.order)
  if(landingShip!==null&&(!canLand||e.id!==landingShip||replay.active()||observer()||game.winner!=null))cancelLanding()
  const hunterRank=p.hunterLevel??0
  const queueHunterRank=game.players[e?.owner]?.hunterLevel??0
  const fleetRank=game.navy>=2?p.frigateLevel??0:0
  const queueRank=game.navy>=2?game.players[e?.owner]?.frigateLevel??0:0
  const ferryRank=p.ferryLevel??0
  const labelJob=item=>{
    if(item?.kind==='transport')return names[item.unit??ferryLabels[ferryRank].id]
    if(item?.kind==='ferryRefit')return t('Aufwerten')+' · '+names[item.unit??ferryLabels[ferryRank+1].id]
    if(item?.kind==='hunter')return names[item.unit??hunterLabels[queueHunterRank].id]
    if(item?.kind==='hunterRefit')return t('Aufwerten')+' · '+names[item.unit??hunterLabels[queueHunterRank+1].id]
    if(item?.kind==='warRaft')return names[item.unit??frigateLabels[queueRank].id]
    if(item?.kind==='frigateRefit')return t('Aufwerten')+' · '+names[item.unit??frigateLabels[queueRank+1].id]
    const unit=byId.get(item?.unit)
    return unit?(item.kind==='upgrade'?t('Aufwerten')+' · ':'')+unit[lang]:names[item?.kind]
  }
  const jobName=labelJob(job)
  const queue=units.length===1&&e.owner===player&&!observer()?e.queue:null
  const editable=queue?.length&&!replay.active()&&game.winner==null
  function removeQueued(index){
    const site=ids.length===1&&game?.entities.find(x=>x.id===ids[0])
    const row=site?.queue?.[index]
    if(row&&site.owner===player)send('dequeue',{version:1,index,length:site.queue.length,kind:row.kind,unit:row.unit??null})
  }
  const jobs=e?.type==='navalYard'?hunterQueue(queue,hunterRank):ferryQueue(frigateQueue(queue,fleetRank),ferryRank)
  showQueue(jobs,labelJob,editable?removeQueued:null,displayRate())
  const built=game.entities.filter(b=>b.owner===player&&b.type==='barracks'&&!b.buildLeft).length
  showWonderClocks()
  $('age').textContent=observer()?t('Beobachter'):epochs[p.epoch][lang]
  const rise=observer()?null:game.entities.find(b=>b.owner===player&&b.queue?.[0]?.kind==='advance')?.queue[0]
  showAge(rise?{name:epochs[p.epoch+1]?.[lang]??'',left:rise.left,total:rise.total,seconds:elapsedSeconds(rise.left,displayRate())}:null)
  $('age').title=game.settings.profile+' · '+epochs[game.settings.startEpoch][lang]+' – '+epochs[game.settings.endEpoch][lang]
  names.advance=epochs[p.epoch+1]?.[lang]??''
  const {active,reserved,capacity,free}=population(game,player)
  $('stock').hidden=observer()
  const miningBonus=!observer()&&siteLimit(game,player,false)===7
  const stock=observer()?'':['food','wood','stone','gold','iron'].map(k=>{
    const power=p.metallurgy===1&&(k==='gold'||k==='iron')?' · '+metallurgyHint(lang):
      miningBonus&&k!=='wood'?' · '+miningHint(lang):''
    return '<span title="'+names[k]+power+'"><small>'+names[k]+'</small>'+p[k]+'</span>'
  }).join('')
    +'<span id="population" title="'+t('Bevölkerung')+'"><small>'+t('Bevölkerung')+'</small>'+active+(reserved?' +'+reserved:'')+'/'+capacity+'</span>'
  const stockChanged=stock!==$('stock').innerHTML
  if(stockChanged){
    $('stock').innerHTML=stock
    if($('wonder-picker').open){
      for(const card of $('wonder-cards').children)
        updateStructureCard(card,card.dataset.fort??card.dataset.wonder,p)
    }
  }
  $('name').textContent=units.length>1?units.length+' '+t('ausgewählt'):unit?.[lang]||names[e?.type==='boat'?portraitId(e):e?.type]||(isGenerated(game.settings)?landscapes[lang][game.settings.terrainKind]:t(game.settings.mapType==='plains'?'Ebene':'Flusswacht'))
  const progress=$('progress')
  const cancelFlight=flight?.job?()=>send('cancelFlight',{ids:[flight.base],version:1,
    upgrade:flight.job.upgrade,finish:flight.finish}):null
  const flightName=flight?.job?.upgrade?(lang==='de'?'Staffel aufrüsten':'Upgrade wing'):
    (lang==='de'?'Jäger bauen':'Build fighter')
  progress.onclick=cancelFlight??(editable?()=>removeQueued(0):null)
  progress.oncontextmenu=progress.onclick?event=>{event.preventDefault();progress.onclick()}:null
  progress.title=cancelFlight||editable?t('Abbrechen')+' · '+(cancelFlight?flightName:jobName):''
  if(units.length>1){
    const sum=key=>units.reduce((total,u)=>total+u[key],0)
    $('info').textContent='♥ '+sum('hp')+' / '+sum('maxHp')+(lang==='de'?' gesamt':' total')
    progress.hidden=true
  }else selectionInfo(e,p,zones,job,jobName,progress)
  if(flight)$('info').textContent+=flightSummary(flight,lang,progress)
  const estimate=$('repair-estimate')
  const summary=units.length===1&&repairSummary(e,1)
  estimate.hidden=!summary
  estimate.classList.toggle('short',!!summary?.missing)
  if(estimate.textContent!==(summary?.text??''))estimate.textContent=summary?.text??''
  const mine=game.attributes&&unit&&e.owner===player
  const improving=mine&&units.length===1&&!!kernel.attribute_allowed(game.attributes,unit.object)
  const owner=game.players[e?.owner]
  const root=unit?line(game.settings.profile,unit):null
  const entry=root&&owner?.improvements?.[root]
  const packed=entry?.levels??0
  if(unit&&!tower&&units.length===1)$('info').textContent+=' · '+stats(owner,unit,packed)
  if(improving){
    $('info').textContent+=' · '+(lang==='de'?'Schritte ':'Steps ')+kernel.attribute_steps(unit.object,packed)+'/'+kernel.attribute_limit()
    if(entry?.left){
      $('info').textContent+=' · '+attrLabels[attributes.indexOf(entry.kind)]+' '+remaining(entry.left)+' s'
      progress.hidden=false
      progress.max=kernel.attribute_ticks()
      progress.value=progress.max-entry.left
      progress.setAttribute('aria-label',attrLabels[attributes.indexOf(entry.kind)])
    }
  }
  const pending=game.entities.filter(b=>b.owner===player&&militarySite(b.type)).flatMap(b=>b.queue.filter(q=>q.kind==='upgrade').map(q=>q.unit))
  const civilQueue=game.entities.filter(b=>b.owner===player&&(isTown(b.type)||b.type==='granary'||b.type==='university'||b.type==='hospital'||b.type==='temple'))
    .flatMap(b=>b.queue.map(q=>q.kind))
  const mobile=units.length&&units.every(e=>e.owner===player&&['villager','soldier','priest','prophet'].includes(e.type))
  const choice=selectedFormation(units)
  const behaviour=game.movement>=8&&mobile?selectedBehaviour(units):null
  const upgradingHunters=game.submarines>=2&&e?.type==='navalYard'&&game.entities.some(site=>site.owner===player&&site.queue?.some(job=>job.kind==='hunterRefit'))
  const upgradingFleet=game.navy>=2&&game.entities.some(site=>site.owner===player&&site.queue?.some(job=>job.kind==='frigateRefit'))
  const upgradingFerry=game.entities.some(site=>site.owner===player&&site.queue?.some(job=>job.kind==='ferryRefit'))
  const warTrain=(e?.type==='dock'||e?.type==='navalYard')&&ferryBlock(game,e,true)
  const ferryTrain=e?.type==='dock'&&ferryBlock(game,e)
  const motorTrain=e?.type==='dock'&&motorOrderBlock(game,player,e,false)
  const motorRefit=e?.type==='dock'&&motorOrderBlock(game,player,e,true)
  const refitting=game.entities.some(site=>site.owner===player&&site.queue?.some(job=>job.kind==='refit'))
  const trainingRanks=p.improvements&&militarySite(e?.type)?
    Object.values(p.improvements).map(r=>r.levels).join(','):''
  const wall=e?.type==='wall'&&e.owner===player&&ids.length===1&&[3,4].includes(game.forts)
  const gate=wall&&gateStatus(game,e)
  const heroSite=e&&e.owner===player&&isTown(e.type)
  const heroReady=heroSite&&canTrainWarrior(game,player)
  const offers=heroSite?[warriors,strategists].map(line=>{
    const successor=nextWarrior(game,player,line)
    const promoting=successor&&game.entities.some(site=>site.owner===player&&site.queue?.some(q=>q.kind==='upgrade'&&q.unit===successor.id))
    return {role:line===warriors?'warrior':'strategist',successor:promoting?null:successor,
      recruit:heroReady&&line[warriorRank(game,player,line)-3]}
  }):[]
  const mounted=e?.owner===player&&ids.length===1&&reconSight(e,p,game.tick)
  const readyRecon=mounted&&reconReady(p.reconCast,game.tick)
  const palisades=e?.owner===player&&ids.length===1&&!e.buildLeft&&palisadesAvailable(game,e)
  const readyPalisades=palisades&&palisadesReady(p.palisadeCasts,game.tick)
  const signature=[displayRate(),warTrain,ferryTrain,motorTrain,motorRefit,game.aviation,flight?.key,mounted,readyRecon,readyPalisades,queue?.map(j=>j.kind+':'+(j.unit??'')).join(','),game.submarines,hunterRank,upgradingHunters,game.navy,fleetRank,upgradingFleet,!!hurricaneOf(game,e),!!e?.cryWait,...offers.flatMap(o=>[o.successor?.id,o.recruit?.id]),gate,loaded,canLand,e?.owner,unit?.id,packed,entry?.kind,trainingRanks,p.boatLevel,refitting,p.ferryLevel,upgradingFerry,choice,behaviour,game.winner,e?.type,civilQueue.join(','),...ids,!!e?.rally,free,p.upgrades?.length,...pending,job?.unit,!!e?.buildLeft,p.researched,p.epoch,p.tech?.length,built,job?.kind,e?.queue?.length].join('/')
  if(signature===previous){
    if(stockChanged&&p.metallurgy===1)for(const update of metalLabels)update(p)
    refreshInvocations(p,e)
    productionDeck.update(p,e?.queue?.length)
    updateFlights?.(flight,p)
    return
  }
  invocationButtons.clear()
  productionDeck.clear()
  updateFlights=null
  metalLabels.length=0
  previous=signature
  const actions=$('actions');actions.replaceChildren()
  function queueShortcut(button,kind,unit=null){
    const waiting=[]
    queue?.forEach((job,index)=>{
      if(index>0&&job.kind===kind&&(job.unit??null)===unit)waiting.push(index)
    })
    if(waiting.length)button.dataset.waiting=waiting.length
    button.oncontextmenu=event=>{
      event.preventDefault()
      if(waiting.length)removeQueued(waiting.at(-1))
    }
  }
  // Keep a line together when the command bar wraps. Some upgrades remain
  // available after their predecessor can no longer be recruited.
  const columns=new Map()
  function action(kind,label,fn,unitId,line){
    const button=document.createElement('button')
    actionArt(button,kind,unitId)
    const text=document.createElement('span')
    text.textContent=label.split(' ').map(t).join(' ')
    button.append(text)
    if(['villager','boat','transport','warRaft','hunter','soldier','priest','prophet'].includes(kind)){
      const unit=kind==='soldier'&&p.upgrades?unitId:null
      queueShortcut(button,kind,unit)
      button.onclick=event=>event.shiftKey?send('trainFive',{version:1,kind:unit??kind}):fn()
    }else button.onclick=fn
    if(line){
      if(!columns.has(line)){
        const column=document.createElement('div')
        column.className='unit-column'
        columns.set(line,column)
        actions.append(column)
      }
      const column=columns.get(line)
      if(kind==='improve'||kind==='fighterUpgrade'){
        button.classList.add('upgrade')
        column.prepend(button)
      }else column.append(button)
    }else actions.append(button)
    return button
  }
  if(replay.active()||game.winner!=null||e?.owner!==player)return
  if(mobile){
    const select=document.createElement('select')
    select.id='formation'
    select.setAttribute('aria-label',t('Formation'))
    select.title=shortcut('formation',t)+' · '+t('Aufstellung wählen, rechts ziehen zum Ausrichten')
    if(!choice||choice==='mixed'){
      select.add(new Option(t(choice?'Gemischte Formation':'Formation')+' · '+shortcut('formation',t),'',true,true))
      select.options[0].disabled=true
    }
    for(const kind of formations)select.add(new Option(t(marchLabels[kind]),kind,false,kind===choice))
    select.onchange=()=>{send('formation',{kind:select.value});select.blur()}
    if(behaviour)actions.append(behaviourPicker(behaviour,lang,send,shortcut('behaviour',t)))
    actions.append(behaviour?tacticalPicker(select,choice??'short'):select)
    if(game.movement>=7){
      action('patrol',t('Patrouille')+' · '+shortcut('patrol',t),()=>{
        cancelLanding()
        setTarget('patrol');scene.preview(null);notice(lang==='de'?'Ziel anklicken · Esc zum Abbrechen':'Choose target · Esc to cancel',0)
      }).id='patrol'
      action('guard',t('Bewachen')+' · '+shortcut('guard',t),()=>{
        cancelLanding()
        setTarget(false);scene.preview(null);notice('');send('guard')
      }).id='guard'
    }
  }
  if(units.length&&units.every(u=>u.owner===player&&flamingBow(p,u))){
    const fire=action('flaming',lang==='de'?'Brandpfeile':'Flaming arrows',()=>{
      signals.cancel()
      setTarget('flaming')
      scene.preview(null)
      notice(lang==='de'?'Brennbares Feindgebäude anklicken · Esc':'Click a flammable enemy building · Esc',0)
    })
    fire.id='flaming'
    fire.title=flamingHint(lang)
  }
  if(units.length===1&&game.mission?.consul===e.id){
    const button=action('conscript',(lang==='de'?'Einberufen':'Conscript')+' · '+kernel.conscription_gold()+' Gold',()=>{
      signals.cancel()
      setTarget('conscript')
      scene.preview(null)
      notice(orderError('conscriptTarget')+' · Esc',0)
    })
    button.id='conscript'
    button.title=orderError('conscriptTarget')+' · '+kernel.conscription_range()+' m'
  }
  if(game.heroes>=4&&units.length===1&&isStrategist(e.unit)){
    if(game.heroes===5){
      const heal=action('heal',lang==='de'?'Heilen':'Heal',()=>{
        signals.cancel()
        setTarget('heal')
        scene.preview(null)
        notice(orderError('healTarget')+' · Esc',0)
      })
      heal.id='heal'
      heal.title=orderError('healTarget')+' · '+kernel.strategist_radius()+' m'
    }
    const cry=action('cry',t('Schlachtruf')+' · '+shortcut('cry',t),()=>{
      signals.cancel()
      setTarget('cry')
      scene.preview(null)
      notice(lang==='de'?'Feindliche Landeinheit anklicken · Esc zum Abbrechen':'Click an enemy land unit · Esc to cancel',0)
    },e.unit)
    cry.id='cry'
    cry.disabled=!!e.cryWait
    cry.title=(lang==='de'?'Moral unterdrücken':'Suppress morale')+' · '+kernel.cry_radius()+' m · '+duration(kernel.cry_duration())+' s'
  }
  if(improving&&!entry?.left){
    const select=document.createElement('select')
    select.id='attribute'
    select.setAttribute('aria-label',lang==='de'?'Einheitentyp verbessern':'Improve unit type')
    for(const [i,kind] of attributes.entries()){
      const offer=quote(game.settings.profile,p,unit,kind)
      if(!offer)continue
      const rank=kernel.attribute_rank(packed,i)+1
      const cost=owner=>Object.entries(metalPrice(owner,offer.price)).filter(([,n])=>n>0).map(([k,n])=>n+' '+names[k]).join(' + ')
      const steps=kernel.attribute_steps(unit.object,offer.next)-kernel.attribute_steps(unit.object,packed)
      const base=[unit.attack,unit.hp,100,unit.range][i]
      const display=n=>Number(combatValue(p,unit,n,i,base).toFixed(3))+(i===2?'%':'')
      const change=base===undefined?'':(' · '+display(packed)+' → '+display(offer.next))
      const prefix=attrLabels[i]+' '+rank+change+' · '
      const option=new Option(prefix+cost(p),kind)
      if(p.metallurgy===1)metalLabels.push(owner=>{option.text=prefix+cost(owner)})
      option.title=steps+' '+(lang==='de'?(steps===1?'Schritt':'Schritte'):(steps===1?'step':'steps'))
      select.add(option)
    }
    if(select.length){
      actions.append(select)
      const buy=action('improve',(lang==='de'?'Typ verbessern':'Improve type')+' · '+duration(kernel.attribute_ticks())+' s',
        ()=>send('attribute',{kind:select.value}))
      buy.id='improve'
      buy.className='upgrade'
      buy.title=lang==='de'?'Gilt für alle aktuellen und künftigen Einheiten dieser Linie':'Applies to all current and future units of this line'
    }
  }
  const fleet=units.some(u=>u.type==='boat')
  if(mobile||fleet){
    action('stop',t('Anhalten')+' · '+shortcut('stop',t),stopSelection).id='stop'
  }
  if(fleet||loaded){
    if(loaded){
      const unload=action('transport',lang==='de'?'Ausladen':'Unload',()=>{
        if(landingShip!==null)return cancelLanding()
        signals.cancel()
        setTarget(false)
        landingShip=e.id
        unload.setAttribute('aria-pressed','true')
        const prompt=tower?orderError('towerReach'):automaticLanding(game.transport)?
          (lang==='de'?'Zielufer anklicken':'Click the destination shore'):
          (lang==='de'?'Nahes Ufer anklicken':'Click a nearby shore')
        const cancel=lang==='de'?' · Esc zum Abbrechen':' · Esc to cancel'
        notice(prompt+cancel,0)
        const hints={
          ready:['Jetzt ausladen','Unload now'],
          approach:['Ufer anfahren · Plätze vorläufig','Sail to shore · Tentative positions'],
          blocked:tower?[prompt,prompt]:['Zu wenig Platz am Ufer','Not enough room on shore'],
          invalid:['Ufer nicht erreichbar','Shore out of reach']
        }
        scene.preview('landing',player,status=>notice((status?hints[status][lang==='de'?0:1]:prompt)+cancel,0))
      },tower?e.unit:undefined)
      unload.id='disembark'
      unload.disabled=!canLand
      unload.setAttribute('aria-pressed',String(landingShip===e.id))
      unload.title=tower?(canLand?orderError('towerReach'):(lang==='de'?'Turm zuerst anhalten':'Stop the tower first')):
        canLand?(lang==='de'?'Alle Passagiere anlanden':'Land all passengers'):
          (lang==='de'?'Boot zuerst anhalten':'Stop the boat first')
    }
    if(units.some(fishingBoat))action('fish',t('Fischgrund zeigen'),showFish)
    markTarget()
    return
  }
  if(e.buildLeft){
    action('cancel',t('Bau abbrechen')+' · '+shortcut('abandon',t),()=>send('abandon'))
    return
  }
  if(flight){
    updateFlights=flightButtons(flight,lang,names,action,send,aimFlight,free)
    updateFlights(flight,p)
    if(cancelFlight){
      const price=flight.job.upgrade?flight.next.upgrade:flight.model.cost
      const button=action('cancel',t('Abbrechen')+' · '+flightName+' · '+shortcut('cancelJob',t),cancelFlight)
      button.id='cancelJob'
      button.title=(lang==='de'?'Erstattung ':'Refund ')+price+' '+names.gold+' + '+price+' '+names.iron
      button.setAttribute('aria-description',button.title)
    }
  }
  if(mounted){
    const button=action('recon',lang==='de'?'Fernblick · 10 s':'Far sight · 10 s',
      ()=>send('recon',{version:1}),e.unit)
    button.disabled=!readyRecon
    button.title=reconHint(lang)
  }
  if(palisades){
    const button=action('palisades',palisadesAction(lang),
      ()=>send('palisades',{version:1}),'wall')
    button.disabled=!readyPalisades
    button.title=palisadesHint(lang,false)
  }
  if(wall){
    const de=lang==='de'
    const button=action('openGate',de?'In Tor umwandeln · kostenlos':'Convert to gate · free',
      ()=>send('openGate',{ids:[e.id],kind:'gate'}),'gate')
    button.disabled=gate!=='ready'
    const hint={
      ready:['Die Mauer behält ihren Standort und ihren Schadensanteil.','The gate keeps the wall’s location and damage percentage.'],
      unit:['Eine Einheit steht im Durchgang. Warte, bis er frei ist.','A unit is in the passage. Wait for it to clear.'],
      occupied:['Ein Hindernis blockiert den Torbogen.','An obstacle blocks the arch.'],
      terrain:['Das Gelände bietet zu wenig Platz für den Torbogen.','The terrain leaves too little room for the arch.'],
      line:['Wähle die Mitte von fünf fertigen, gleichmäßig verteilten Mauerstücken in gerader Linie.',
        'Select the middle of five completed, evenly spaced wall sections in a straight line.']
    }
    button.title=(hint[gate]??hint.line)[de?0:1]
  }
  if(e.type==='villager'){
    const build=(kind,hint)=>{
      const stage=kind==='settlement'?foundation(game,player):kind
      const label=()=>names[stage]+' · '+priceLabel(stage)
      const button=action(stage,label(),()=>beginBuild(kind))
      productionDeck.build(button,buildPrice(stage,p,game.forts??fortLatest),p,hint)
      if(p.metallurgy===1)metalLabels.push(()=>{button.firstElementChild.textContent=label()})
    }
    build('settlement')
    build('house')
    if(units.every(u=>u.type==='villager'))action('populate',t('Besiedeln'),()=>{
      setTarget('populate');scene.preview(null)
      notice('Dauerhaft besetzen · Gebäude anklicken · Esc zum Abbrechen',0)
    })
    build('barracks')
    if(canBuildRange(p))build('archery')
    if(game.stable&&canBuildStable(p))build('stable')
    if(kernel.siege_available(game.siege,p.epoch))build('siege')
    if(p.tech&&p.epoch>=3){build('granary');build('farm');build('university')}
    if(game.medicine&&p.epoch>=3)build('hospital')
    if(game.faith)build('temple')
    if(game.forts&&fortSupported(game.forts))action('forts',lang==='de'?'Befestigungen':'Fortifications',()=>chooseStructure(true),'tower')
    if(game.wonders&&kernel.wonder_unlocked(game.settings.startEpoch,p.epoch))
      action('wonders',lang==='de'?'Weltwunder':'Wonders',()=>chooseStructure(),'babel')
    if(kernel.airfield_available(game.aviation??0,p.epoch,game.settings.profile==='AoC')&&units.every(u=>u.type==='villager'))
      build('airfield',game.aviation>=2?(lang==='de'?'Auf freiem Land bauen · Jäger bauen und aufrüsten':'Build on open land · Build and upgrade fighters'):airfieldHint)
    if(game.fishing&&hasWater(game.settings)&&units.every(u=>u.type==='villager')){
      if(p.epoch>=2)build('dock')
      if(kernel.yard_available(game.submarines??0,p.epoch,game.settings.profile==='AoC'))build('navalYard',yardHint(game.submarines))
    }
  }
  function offerOrder(button,price,hint,places=1,queued=false,restriction){
    productionDeck.order(button,price,queued,hint,p,e.queue.length,places,free,restriction)
  }
  if(e.type==='temple'){
    for(const kind of Object.keys(specialists)){
      const spec=templeTraining(p,kind)
      const train=action(kind,names[kind]+' · '+spec.price.food+' '+names.food+' + '+spec.price.gold+' '+names.gold,
        ()=>send('train',{kind}),kind,kind)
      offerOrder(train,spec.price,'♥ '+faithHealth(p,kind)+' · '+duration(spec.ticks)+' s')
    }
  }
  if(units.length===1&&e.type==='prophet'){
    for(const kind of disasters){
      if(statusSpell(kind)&&game.faith<6)continue
      if(kind==='volcano'&&game.faith<5)continue
      if(kind==='hurricane'&&(game.faith<4||!hasWater(game.settings)))continue
      const steering=kind==='hurricane'&&!!hurricaneOf(game,e)
      const f=patterns[kind]
      if(kind==='hurricane'&&building===kind){
        setTarget(false);scene.preview(null);notice('')
      }
      const name=game.faith>=3?spellNames[kind]?.[lang]??names[kind]:names[kind]
      const spell=action(kind,steering?(lang==='de'?'Hurrikan lenken':'Steer hurricane'):name+' · '+f.cost+(lang==='de'?' Energie':' energy'),()=>{
        setTarget(kind);scene.preview(kind,player);notice(lang==='de'?'Ziel anklicken · Esc zum Abbrechen':'Choose target · Esc to cancel',0)
      })
      spell.classList.add('invocation')
      const label=spell.firstElementChild
      spell.setAttribute('aria-label',label.textContent)
      const cost=document.createElement('small')
      cost.textContent=steering?(lang==='de'?'Kostenlos':'Free'):f.cost+(lang==='de'?' Energie':' energy')
      label.replaceChildren(steering?label.textContent:name,' ',cost)
      invocationButtons.set(kind,spell)
    }
    refreshInvocations(p,e)
  }
  if(e.type==='navalYard'&&game.submarines>=2){
    for(const upgrade of [false,true]){
      const quote=hunterOrder(game.settings.profile,p.epoch,hunterRank,upgrade,thirdWord(p.civilization?.mask))
      if(!quote)continue
      const rank=hunterRank+Number(upgrade),id=hunterLabels[rank].id
      const {price,ticks,hp}=quote
      const title=(upgrade?t('Aufwerten')+' · ':'')+names[id]
      const cost=price.wood+' '+names.wood+' + '+price.iron+' '+names.iron
      const button=action(upgrade?'improve':'hunter',title+' · '+cost,
        ()=>send(upgrade?'upgrade':'train',{kind:'hunter'}),id,'hunter')
      button.dataset.unit=upgrade?'hunterRefit':'hunter'
      button.dataset.hunterLevel=rank
      offerOrder(button,price,shipHelp({...hunterStatsFor(p,rank),hp},ticks),upgrade?0:1,upgrade&&upgradingHunters,!upgrade&&warTrain)
    }
  }
  if(e.type==='dock'){
    const civil=civilianTraining(p,'boat')
    const train=action('boat',names.boat+' · '+civil.price.wood+' '+names.wood,()=>send('train',{kind:'boat'}),'boat','boat')
    if(game.transport){
      const stats=ferryStats(game,player),next=ferryUpgrade(game,player)
      const details=boat=>'♥ '+boat.hp+' · '+boat.slots+' '+(lang==='de'?'Plätze':'slots')+' · '+duration(boat.ticks)+' s'+
        (boat.speed?' · '+(boat.speed/20).toLocaleString(lang)+' m/s':'')
      const id=ferryLabels[ferryRank].id
      const ferry=action('transport',names[id]+' · '+stats.wood+' '+names.wood,()=>send('train',{kind:'transport'}),id,'transport')
      ferry.dataset.unit='transport'
      ferry.dataset.ferryLevel=ferryRank
      offerOrder(ferry,{wood:stats.wood},details(stats),1,false,ferryTrain)
      if(next){
        const target=ferryLabels[ferryRank+1].id
        const title=names.ferryRefit+' · '+next.wood+' '+names.wood+' → '+names[target]
        const upgrade=action('improve',title,()=>send('upgrade',{kind:'transport'}),target,'transport')
        upgrade.dataset.unit='ferryRefit'
        upgrade.dataset.ferryLevel=ferryRank+1
        offerOrder(upgrade,{wood:next.wood},details(next),0,upgradingFerry)
      }
    }
    if(game.navy&&p.epoch>=frigates[0].epoch){
      const current=frigates[fleetRank],next=frigates[fleetRank+1]
      const order=(rank,upgrade)=>{
        const id=frigateLabels[rank].id,ship=frigateStatsFor(p,rank)
        const {price,ticks}=upgrade?ship.upgrade:ship
        const title=(upgrade?t('Aufwerten')+' · ':'')+names[id]
        const cost=price.wood+' '+names.wood+' + '+price.iron+' '+names.iron
        const button=action(upgrade?'improve':'warRaft',title+' · '+cost,
          ()=>send(upgrade?'upgrade':'train',{kind:'warRaft'}),id,'warRaft')
        button.dataset.unit=upgrade?'frigateRefit':'warRaft'
        button.dataset.frigateLevel=rank
        offerOrder(button,price,shipHelp(ship,ticks),upgrade?0:1,upgrade&&upgradingFleet,!upgrade&&warTrain)
      }
      if(current)order(fleetRank,false)
      if(game.navy>=2&&next?.upgrade&&p.epoch>=next.epoch)order(fleetRank+1,true)
    }
    const level=p.boatLevel??0
    const cost=kernel.boat_upgrade_cost(p.epoch,game.settings.profile==='AoC',level)
    if(cost){
      const upgrade=action('improve',names.refit+' · '+cost+' '+names.food+' + '+cost+' '+names.wood,()=>send('upgrade',{kind:'boat'}),null,'boat')
      const hint='♥ '+modified(p,'health',kernel.boat_hp(level+1))+' · '+duration(kernel.boat_upgrade_ticks())+' s'
      offerOrder(upgrade,{food:cost,wood:cost},hint,0,refitting,motorRefit)
    }
    const hint='♥ '+modified(p,'health',kernel.boat_hp(level))+' · '+t('Ladung')+' '+kernel.boat_capacity()+' '+names.food+' · '+duration(civil.ticks)+' s'
    offerOrder(train,civil.price,hint,1,false,motorTrain)
    action('fish',t('Fischgrund zeigen'),showFish)
  }
  if(militarySite(e.type)){
    if(!p.upgrades)action('soldier','Speerträger · 30 Nahrung + 30 Eisen',()=>send('train',{kind:'soldier'}),'spearman','spearman')
    else{
      const {train,upgrade}=productionOptions(game.settings,p,e.type,e.type==='stable'?game.stable:game.siege)
      const offer=(u,modernize)=>{
        const {price,ticks}=modernize?u.upgrade:troopTraining(p,u)
        const cost=Object.entries(price).filter(([,n])=>n).map(([k,n])=>n+' '+names[k]).join(' + ')
        const label=(modernize?t('Aufwerten')+' · ':'')+u[lang]+' · '+cost
        const button=action(modernize?'improve':'soldier',label,()=>send(modernize?'upgrade':'train',{kind:u.id}),u.id,modernize?u.previous:u.id)
        const ranks=levels(game.settings.profile,p,u)
        let hint='♥ '+combatValue(p,u,ranks,1,u.hp)+' · '+stats(p,u,ranks)+' · '+duration(ticks)+' s'
        if(!modernize)hint+=' · '+t('Bevölkerung')+' '+(u.population??1)
        offerOrder(button,price,hint,modernize?0:u.population??1,modernize&&pending.includes(u.id))
      }
      for(const u of upgrade)offer(u,true)
      for(const u of train)offer(u,false)
    }
  }
  if(isTown(e.type)){
    const civil=civilianTraining(p,'villager')
    const train=action('villager',names.villager+' · '+civil.price.food+' '+names.food,()=>send('train',{kind:'villager'}),'villager','villager')
    train.id='trainVillager'
    offerOrder(train,civil.price,duration(civil.ticks)+' s · '+shortcut('trainVillager',t))
    for(const {role,successor,recruit} of offers){
      if(successor){
        const label=t('Aufwerten')+' · '+successor[lang]+' · '+successor.upgrade.price.gold+' '+names.gold
        const promote=action('improve',label,()=>send('upgrade',{kind:successor.id}),successor.id,role)
        promote.id='upgrade-'+role
        const hint=duration(successor.upgrade.ticks)+' s · '+stats(p,successor,levels(game.settings.profile,p,successor))
        offerOrder(promote,successor.upgrade.price,hint,0)
      }
      if(recruit){
        const label=recruit[lang]+' · '+Object.entries(recruit.price).map(([k,n])=>n+' '+names[k]).join(' + ')
        const hero=action('soldier',label,()=>send('train',{kind:recruit.id}),recruit.id,role)
        hero.id='train-'+role
        const effect=recruit.strategist?(lang==='de'?'Stratege · Heilung':'Strategist · Healing')+' +25 / 3 s · '+kernel.strategist_radius():
          (lang==='de'?'Krieger · Moral':'Warrior · Morale')+' '+kernel.warrior_morale(0,0,0)+' · '+kernel.warrior_radius()
        offerOrder(hero,recruit.price,effect+' m · '+duration(recruit.ticks)+' s')
      }
    }
    if(next){
      const button=action('advance',names.advance+' · '+built+'/'+next.required+' '+t('Kasernen'),()=>send('advance'))
      button.id='advanceAge'
      const hint=Object.entries(next.price).filter(([,n])=>n).map(([k,n])=>n+' '+names[k]).join(' · ')+' · '+duration(next.ticks)+' s · '+shortcut('advanceAge',t)
      productionDeck.advance(button,next,civilQueue.includes('advance'),hint,p,e.queue.length,built)
    }
    if(!p.tech&&!p.researched)action('research','Handaxt · 100 Nahrung + 100 Holz',()=>send('research'))
  }
  for(const tech of technologies){
    if(!p.tech||!enabled(game,tech)||tech.site!==(e.type==='capital'?'town':e.type)||!available(p,tech))continue
    const button=action('research',tech[lang]+' · '+Object.entries(tech.price).map(([k,n])=>n+' '+names[k]).join(' + '),
      ()=>send('research',{kind:tech.id}))
    const effect=tech.fortRank?fortEffect(tech.fortRank,lang,p):tech.site==='temple'?faithLabel(tech,lang,p):tech.site==='hospital'?medicalLabel(tech,lang,p,game.housing>=3):tech.universityWard?wardInfo(tech.universityWard):tech.dockRepair?dockInfo(tech.dockRepair):tech.fee?t('Tributgebühr')+' · '+tech.fee+' %':
      tech.buildingSight?t('Gebäudesicht')+' +'+tech.buildingSight:
      tech.buildingHp?t('Gebäude-Lebenspunkte')+' +'+tech.buildingHp+' % '+t('des Grundwerts'):
      names[tech.resource]+' · −'+tech.percent+' % '+t('Arbeitszeit')
    queueShortcut(button,tech.id)
    productionDeck.add(button,tech,civilQueue.includes(tech.id),effect+' · '+duration(tech.ticks)+' s',p,e.queue.length)
  }
  if(rallySource(e.type)){
    action('rally',t('Sammelpunkt'),()=>{setRally(e.id);notice(lang==='de'?'Ziel anklicken · Esc zum Abbrechen':'Choose target · Esc to cancel',0)})
    if(e.rally)action('cancel',t('Sammelpunkt löschen'),()=>send('rally',{kind:'clear'}))
  }
  if(game.faith&&ids.length===1&&['university','temple','hospital'].includes(e.type)&&!e.queue.length){
    const demolish=action('demolish',lang==='de'?'Abreißen':'Demolish',()=>{
      demolish.hidden=true
      const confirm=action('demolish',lang==='de'?'Ohne Erstattung abreißen':'Demolish without refund',
        ()=>send('demolish',{ids:[e.id],kind:e.type}))
      const cancel=action('guard',lang==='de'?'Behalten':'Keep',()=>{
        confirm.remove()
        cancel.remove()
        demolish.hidden=false
        demolish.focus()
      })
      cancel.focus()
    })
  }
  if(editable)action('cancel',t('Abbrechen')+' · '+jobName+' · '+shortcut('cancelJob',t),()=>send('cancel',{kind:job.kind})).id='cancelJob'
  markTarget()
}
const mission=playMission(params,room,scene,journal)
let liveRate=1
function connect(){
  seq=null
  ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws')
  const key='earth:'+room
  let joined=false,token=localStorage.getItem(key)
  function releaseSeat(message){
    if(localStorage.getItem(key)===token)localStorage.removeItem(key)
    $('confirm-slot').close()
    $('waiting').close()
    $('status').textContent='offline'
    $('actions').replaceChildren()
    showQueue(null)
    tributes.disconnect()
    game=null
    sound.sync(null,player)
    notice(message,0)
  }
  const soloChoices=solo&&!mission.scenario?JSON.parse(sessionStorage.getItem(soloKey(room))??'null')??undefined:undefined
  ws.onopen=()=>ws.send(JSON.stringify({type:'join',soloChoices,scenario:mission.scenario,stateCodec:stateCodec(),stateWindow:1,stateDelta:1,room,count,solo,settings,lobby:waitForTeams,observe:joinObserver&&!token,token}))
  ws.onmessage=receiveStates(ws,m=>{
    if(m.type==='flare')return signals.receive(m)
    if(m.type==='diplomacy')return tributes.announce(m)
    if(m.type==='tribute')return tributes.receive(m)
    if(m.type==='chat'||m.type==='lobby-chat')return teams.receive(m)
    if(m.type==='error'){
      if(!joined&&token&&m.message==='Ungültiger Zugang'){
        // A seat can be reassigned while this browser is offline. Require
        // a new, explicit join instead of taking any other free seat.
        ws.onclose=null
        ws.close()
        releaseSeat(m.message)
        $('join-error').hidden=false
        if(!lobby.open)lobby.showModal()
        return
      }
      const message=orderError(m.message)
      if($('waiting').open)return teams.error(message)
      return notice(message,joined?3000:0)
    }
    if(m.type==='welcome'){
      liveRate=m.tickMs?100/m.tickMs:1
      if(soloChoices)sessionStorage.removeItem(soloKey(room))
      joined=true;seq=m.lastSeq;player=m.player;token=m.token;localStorage.setItem(key,token);teams.error('');notice('')
    }
    if(m.type==='playback')return replay.receive(m)
    if(m.type!=='state'||replay.active())return
    replay.sync(m.game,player)
    if(!game)syncGeneratedMap(lobby,m.game.settings)
    const previousFlight=game?.flight
    game=m.game
    if(liveRate!==1)game.liveRate=liveRate
    // The next state may follow later than one regular interval.
    if(m.hold)game.stretch=m.hold/(100/liveRate*(game.settings.speed===.5?2:1))
    teams.sync(m,player)
    if(!m.lobby&&!observer()&&!game.players[player].resigned){
      for(const line of flightMessages(previousFlight,game.flight,player,lang))journal.append(line)
    }
    signals.sync(m,player)
    tributes.sync(m,player)
    if(!focused&&!m.lobby){
      if(solo||game.roles?.includes('computer')){
        $('ai-difficulty').textContent=difficultyLabel(game.settings)
        $('ai-difficulty').hidden=false
      }
      const base=game.entities.find(e=>(observer()||e.owner===player)&&isTown(e.type))
      if(base){
        ids=[base.id]
        centerTown(base,game.settings)
        if(game.settings.mapType==='plains')scene.facePlainsTown(base)
        if(isGenerated(game.settings)){
          const barracks=game.entities.find(e=>e.owner===base.owner&&e.type==='barracks')
          if(barracks)scene.facePlainsTown({x:base.z-barracks.z,z:barracks.x-base.x})
        }
      }
      if(observer())notice('Beobachter')
      focused=true
    }
    mission.sync?.(game)
    sound.sync(m.lobby?null:game,player)
    const identity=observer()||m.lobby?.roles?.[player]==='observer'?'Beobachter':'Spieler'
    $('status').textContent=solo?t('Einzelspieler · gegen Computer'):t(identity)+' '+(player+1)+' · '+onlineCount(m)
    refresh()
    if(game.winner!=null){
      setRally(null);setTarget(false);scene.preview(null)
      notice(outcome(game,player),0)
    }else if(game.players[player].resigned){
      setRally(null);setTarget(false);scene.preview(null);notice('Aufgegeben · Beobachter',0)
    }
  })
  ws.onclose=e=>{
    aimFlight(null)
    cancelLanding()
    signals.hide()
    sound.sync(null,player)
    replay.disconnect()
    if(e.code===4002)return releaseSeat('Der Gastgeber hat deinen Platz neu vergeben.')
    const reason=e.code===4001?'Spielplatz in einem anderen Fenster geöffnet':'Verbindung wird wiederhergestellt …'
    tributes.disconnect()
    teams.disconnected(reason)
    notice(reason,0)
    if(e.code===4001)return
    setTimeout(connect,1500)
  }
}
$('go-home').href='/?lang='+lang
if([...params.keys()].every(key=>['lang','lite','fps'].includes(key)))home(sound)
else connect()
const groups=new Map()
const updateMembers=memberPanel($('members'),$('member-page'),lang,id=>{
  if(!game||graphicsLost||$('waiting').open||!ids.includes(id))return
  signals.cancel()
  lastGroup=null
  ids=[id]
  answer('select')
  refresh()
})
const updateHud=matchHud(lang,groupAction,selectIdle,scene.onFrameRate)
skyButton(scene.sky,lang)
function groupAction(slot,e){
  if(!game||observer()||graphicsLost||$('waiting').open)return
  if(e.shiftKey){
    lastGroup=null
    const own=game.entities.filter(unit=>ids.includes(unit.id)&&unit.owner===player)
    if(!own.length)return notice('Keine eigene Auswahl')
    groups.set(slot,own.map(unit=>unit.id))
    refresh()
    notice(t('Gruppe gespeichert')+' · '+slot,1400)
  }else if(groups.has(slot)){
    const members=game.entities.filter(unit=>unit.owner===player&&groups.get(slot).includes(unit.id))
    ids=members.map(unit=>unit.id)
    answer('select')
    if(members.length&&lastGroup?.slot===slot&&e.timeStamp-lastGroup.at<400){
      const mean=axis=>members.reduce((sum,unit)=>sum+unit[axis],0)/members.length
      scene.center.set(mean('x'),0,mean('z'))
    }
    lastGroup={slot,at:e.timeStamp}
    refresh()
  }
}
let idleCursor=0
function selectIdle(add){
  if(!game||observer()||graphicsLost||$('waiting').open)return
  const citizen=idleCitizen(game.entities,player,idleCursor)
  if(!citizen)return
  idleCursor=citizen.id
  lastGroup=null
  const own=add?game.entities.filter(e=>e.owner===player&&ids.includes(e.id)).map(e=>e.id):[]
  ids=[...new Set([...own,citizen.id])]
  answer('select',[citizen.id])
  scene.center.set(citizen.x,0,citizen.z)
  refresh()
}
const box=$('box')
function rally(x,z,target){
  const site=ids.length===1&&game?.entities.find(e=>e.id===ids[0]&&e.owner===player)
  if(game?.winner!=null||!site||site.buildLeft||!rallySource(site.type))return false
  const gather=isTown(site.type)&&target&&!['deer','fish'].includes(target.type)&&!target.remembered&&
    (target.owner===-1||target.type==='farm'&&target.owner===player)
  send('rally',gather?{target:target.id}:{x,z})
  setRally(null);notice('')
  return true
}
function party(){
  return game.entities.filter(u=>u.owner===player&&ids.includes(u.id)&&['villager','soldier','priest','prophet','boat'].includes(u.type))
}
function orderError(code){
  if(code==='gatherFull'){
    const limit=siteLimit(game,player,false)
    return lang==='de'?'Höchstens '+limit+' Bürger je Mine oder Beerenstelle':'Up to '+limit+' citizens per mine or forage patch'
  }
  if(code==='afflicted')return lang==='de'?'Erkrankte Einheiten können nicht einsteigen':'Affected units cannot board'
  if(code==='beach'&&automaticLanding(game?.transport))return lang==='de'?
    'Freies, erreichbares Ufer wählen':'Choose open, reachable ground on the shore'
  if(isGenerated(game?.settings)){
    if(code==='shore')return 'Gebäude an Land bis 3,5 m vom Wasser platzieren'
    if(code==='water')return 'Schiffbares Wasser wählen'
  }
  return errors[code]||code
}
// Only the legacy ford divides water orders by the sign of the x coordinate.
function sameArm(x,other){return !hasRiver(game.settings)||x*other>0}
function sail(units,hit,target){
  const fish=target?.type==='fish'&&!target.remembered
  const fleet=units.filter(u=>u.type==='boat')
  if(!fleet.length){
    if(target&&isTower(target)&&target.owner===player&&units.length){
      if(units.some(u=>u.affliction)){
        notice(orderError('afflicted'))
      }else if(units.some(u=>!towerPassenger(game,u))){
        notice(lang==='de'?'Nur Infanterie und Bürger auswählen':'Select only infantry and citizens')
      }else if(target.order||units.length+target.passengers.length>towerCapacity(target)){
        notice(orderError('hold'))
      }else if(units.some(u=>!towerNear(game,target,u))){
        notice(lang==='de'?'Freien Zugang zum Turm innerhalb von 3 m wählen':'Move within 3 m of the tower with a clear path')
      }else send('board',{ids:units.map(u=>u.id),target:target.id})
      return true
    }
    if(target?.transport&&target.owner===player&&units.length){
      if(units.some(u=>isTower(u)&&u.passengers?.length)){
        notice(lang==='de'?'Vor der Überfahrt den Turm ausladen':'Unload the tower before boarding the boat')
        return true
      }
      if(game.transport>=3&&target.passengers){
        const free=ferryStats(game,player).slots-cargoSlots(game,target.passengers)
        const needed=cargoSlots(game,units)
        if(needed>free){
          notice(lang==='de'?'Benötigte Plätze: '+needed+' · Frei: '+free:'Slots needed: '+needed+' · Free: '+free)
          return true
        }
      }
      send('board',{ids:units.map(u=>u.id),target:target.id})
      return true
    }
    if(!fish)return false
    notice('Fischerboot auswählen')
    return true
  }
  if(target?.type==='boat'&&!target.remembered&&target.owner>=0&&target.owner!==player&&!allied(target.owner)){
    const rafts=fleet.filter(u=>(u.warRaft||u.hunter)&&sameArm(u.x,target.x))
    if(rafts.length){
      scene.confirm(hit,'attack')
      send('attack',{ids:rafts.map(u=>u.id),target:target.id})
      return true
    }
  }
  if(fleet.length===1&&fleet[0].transport&&fleet[0].passengers.length&&
    !target&&!boatPoint(game.settings,hit.x,hit.z)){
    send(automaticLanding(game.transport)?'land':'disembark',{ids:[fleet[0].id],x:hit.x,z:hit.z})
    return true
  }
  if(target?.type==='dock'&&target.owner===player&&!target.buildLeft){
    const loaded=fleet.filter(u=>u.load&&sameArm(u.x,target.x))
    if(loaded.length){
      send('unload',{ids:loaded.map(u=>u.id),target:target.id})
      return true
    }
  }
  if(!fish&&((target&&!target.remembered)||!boatPoint(game.settings,hit.x,hit.z))){
    if(fleet.length<units.length)return false
    notice(orderError('water'))
    return true
  }
  const x=fish?target.x:hit.x
  if(fish&&!fleet.some(fishingBoat)){
    notice('Fischerboot auswählen')
    return true
  }
  const actors=fleet.filter(u=>(!fish||fishingBoat(u))&&sameArm(u.x,x))
  if(!actors.length){
    notice(orderError('water'))
    return true
  }
  const type=fish?'gather':'move'
  scene.confirm(hit,type)
  send(type,{ids:actors.map(u=>u.id),...(fish?{target:target.id}:{x,z:hit.z})})
  return true
}
for(const event of ['click','contextmenu'])$('map').addEventListener(event,e=>{
  if(landingShip===null)return
  e.preventDefault()
  e.stopImmediatePropagation()
  landAt(minimapPoint(e,worldSize(game.settings)))
},true)
$('map').oncontextmenu=e=>{
  e.preventDefault()
  if(!game||replay.active()||graphicsLost||building||game.winner!=null)return
  const {x,z}=minimapPoint(e,worldSize(game.settings))
  if(rally(x,z))return
  const units=party()
  if(!units.length||sail(units,{x,z}))return
  scene.confirm({x,z},'move')
  send('move',{ids:units.filter(u=>u.type!=='boat').map(u=>u.id),x,z,append:e.shiftKey,engage:e.ctrlKey})
}
let anchor=null,direction=null
function endGesture(){
  scene.wallAnchor(null)
  scene.runwayAnchor(null)
  anchor=null;direction=null;start=null;box.hidden=true;scene.march()
}
// A pointer held across a loss must not turn into an order on release.
// Install only after the scene and gesture state have been initialized.
canvas.addEventListener('webglcontextlost',()=>{
  cancelLanding()
  signals.cancel()
  endGesture()
  aimFlight(null)
  if(building||rallySite)notice('')
  setTarget(false)
  setRally(null)
  scene.preview(null)
})
function dragMarch(e){
  if(!anchor||!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])<8)return
  const point=scene.ground(e.clientX,e.clientY)
  if(!point)return
  const units=game.entities.filter(u=>ids.includes(u.id)&&u.owner===player)
  if(!units.length||units.length>200)return
  direction=Math.atan2(point.x-anchor.x,point.z-anchor.z)
  scene.march(marchSlots(units,anchor.x,anchor.z,direction,e.shiftKey,game.settings))
}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
  if(!game||graphicsLost||scene.contextLost()||e.button===2&&replay.active())return
  if(landingShip!==null){
    if(e.button===0||e.button===2)landAt(scene.ground(e.clientX,e.clientY))
    return
  }
  if(signals.active()){
    if(e.button===0)signals.aim(scene.ground(e.clientX,e.clientY))
    else signals.cancel()
    return
  }
  canvas.setPointerCapture(e.pointerId)
  start=[e.clientX,e.clientY]
  if(building==='airfield'&&game.aviation>=2&&e.button===0)scene.runwayAnchor(anchor=scene.ground(...start))
  if(building==='wall'&&e.button===0)scene.wallAnchor(anchor=scene.ground(...start))
  if(e.button===2&&!observer()&&!building&&!rallySite&&$('formation'))anchor=scene.ground(...start)
}
canvas.onpointermove=e=>{
  if(e.buttons===2)return dragMarch(e)
  if(!start||e.buttons!==1||building==='wall'||building==='airfield')return
  const [x,y]=start
  box.hidden=false
  Object.assign(box.style,{left:Math.min(x,e.clientX)+'px',top:Math.min(y,e.clientY)+'px',width:Math.abs(e.clientX-x)+'px',height:Math.abs(e.clientY-y)+'px'})
}
canvas.onpointercancel=endGesture
canvas.onpointerup=e=>{
  if(!start||graphicsLost||scene.contextLost())return
  const [u,v]=start,x=e.clientX,y=e.clientY
  if(e.button===2)dragMarch(e)
  if(e.button===2&&anchor&&direction!==null){
    send('move',{x:anchor.x,z:anchor.z,heading:direction,append:e.shiftKey,engage:e.ctrlKey})
    scene.confirm(anchor,'move')
    endGesture()
    return
  }
  const runwayStart=building==='airfield'&&e.button===0?anchor:null
  const wallStart=building==='wall'&&Math.hypot(x-u,y-v)>=8?anchor:null
  endGesture()
  const hit=scene.pick(x,y),target=game.entities.find(t=>t.id===hit.id)
  if(e.button===2&&(observer()||replay.active()))return
  if(flightTarget){
    const {id,base}=flightTarget
    aimFlight(null)
    if(e.button===0&&ids.length===1&&ids[0]===base&&Number.isFinite(hit.x)&&Number.isFinite(hit.z)){
      send('dispatch',{ids:[base],plane:id,x:hit.x,z:hit.z})
      scene.confirm(hit,'move')
    }
    return
  }
  if((e.button===2||rallySite)&&rally(hit.x,hit.z,target))return
  if(building){
    const kind=building,turn=scene.siteTurn();setTarget(false);scene.preview(null);notice('')
    if(kind==='conscript'){
      if(!canConscript(game,party()[0],target)){
        setTarget('conscript')
        notice(orderError('conscriptTarget')+' · Esc',0)
        return
      }
      send('conscript',{target:target.id})
      scene.confirm(hit,'move')
    }else if(kind==='heal'){
      if(!healingState(game,party()[0],target)){
        setTarget('heal')
        notice(orderError('healTarget')+' · Esc',0)
        return
      }
      send('heal',{target:target.id})
      scene.confirm(hit,'move')
    }else if(kind==='flaming'){
      if(e.button!==0)return
      if(fireClass(target)!==1||friendly(game,player,target.owner)){
        setTarget('flaming')
        notice(lang==='de'?'Brennbares Feindgebäude anklicken · Esc':'Click a flammable enemy building · Esc',0)
        return
      }
      send('attack',{kind,target:target.id})
      scene.confirm(hit,'attack')
    }else if(kind==='cry'){
      if(e.button!==0)return
      const caster=party()[0]
      if(!caster||!target||target.remembered||target.owner<0||friendly(game,player,target.owner)||
        !['soldier','villager','dog','priest','prophet'].includes(target.type)||
        !kernel.cry_reaches(target.x-caster.x,target.z-caster.z)){
        setTarget('cry')
        notice(orderError('cryTarget')+' · Esc',0)
        return
      }
      send('cry',{target:target.id})
      scene.confirm(hit,'attack')
    }else if(disasters.includes(kind)){
      if(e.button===0){
        const aim=targetedSpell(game,kind)?target:hit
        if(!invocationTarget(game,party()[0],aim,kind)){
          setTarget(kind)
          scene.preview(kind,player,()=>notice(lang==='de'?'Ziel anklicken · Esc zum Abbrechen':'Choose target · Esc to cancel',0))
          notice(wardAt(game,player,aim)&&!(kind==='hurricane'&&hurricaneOf(game,party()[0]))?
            (lang==='de'?'Tempelschutz · Anderes Ziel wählen · Esc':'Temple protection · Choose another target · Esc'):kind==='storm'&&game.faith>=7?
            (lang==='de'?'Sichtbares Gebäude oder Schiff in Reichweite wählen · Esc':'Choose a visible building or ship in range · Esc'):kind==='plague'?
            (lang==='de'?'Sichtbare Landtruppe wählen · Esc':'Choose a visible land unit · Esc'):kind==='hurricane'?
            (lang==='de'?'Erreichbares Wasser wählen · Esc':'Choose reachable water · Esc'):(kind==='malaria'||kind==='quake'&&game.faith>=3)?
            (lang==='de'?'Land in Reichweite wählen · Esc':'Choose land in range · Esc'):
            (lang==='de'?'Außer Reichweite · Neues Ziel wählen · Esc':'Out of range · Choose another target · Esc'),0)
          return
        }
        send(kind==='hurricane'&&hurricaneOf(game,party()[0])?'steer':'invoke',targetedSpell(game,kind)?{kind,target:target.id}:{kind,x:hit.x,z:hit.z})
        scene.confirm(hit,'attack')
      }
    }else if(kind==='patrol'){
      if(e.button===0){
        send('patrol',{x:hit.x,z:hit.z,append:e.shiftKey})
        scene.confirm(hit,'move')
      }
    }else if(kind==='populate'){
      if(target&&target.owner===player&&civic[target.type])send('populate',{target:target.id})
      else notice('Ungeeignetes Gebäude')
    }else if(e.button===0){
      if(wallStart)send('wallLine',{version:game.forts,x:wallStart.x,z:wallStart.z,endX:hit.x,endZ:hit.z,append:e.shiftKey})
      else if(runwayStart){
        if(Number.isFinite(hit.x)&&Number.isFinite(hit.z))
          send('build',{kind,...runwaySite(runwayStart,hit,turn),append:e.shiftKey})
      }else send('build',{kind,x:hit.x,z:hit.z,append:e.shiftKey,...(turn&&kind!=='airfield'?{siteTurn:turn}:{})})
      if(e.shiftKey)beginBuild(kind,turn)
    }
  }else if(e.button===2&&ids.length){
    const units=party()
    if(units.length===1&&healingState(game,units[0],target)){
      send('heal',{target:target.id})
      scene.confirm(hit,'move')
      return
    }
    if(sail(units,hit,target))return
    const land=units.filter(u=>u.type!=='boat')
    if(!land.length)return
    const noAttack=lang==='de'?'Belagerungstürme transportieren Einheiten und können nicht angreifen':'Siege towers carry units and cannot attack'
    if(!target?.remembered&&(target?.type==='deer'||target?.type==='carcass')){
      // Keep soldiers out of a mixed hunting party to preserve the food yield.
      const hunters=land.filter(u=>u.type==='villager')
      const type=hunters.length?'gather':'attack'
      const actors=hunters.length?hunters:land.filter(u=>u.type==='soldier'&&!isTower(u)&&target.type==='deer')
      if(!actors.length)return notice(target.type==='deer'&&land.every(isTower)?noAttack:'Bitte nur Bürger auswählen')
      scene.confirm(hit,type)
      send(type,{ids:actors.map(u=>u.id),target:target.id})
      return
    }
    if(land.length===1&&land[0].type==='priest'&&target&&!target.remembered&&target.owner>=0&&target.owner!==player&&!allied(target.owner)){
      send('convert',{ids:[land[0].id],target:target.id})
      scene.confirm(hit,'attack')
      return
    }
    const repair=target?.hp<target?.maxHp&&target.queue&&land.every(u=>u.type==='villager')
    const type=!target||target.remembered?'move':target.owner<0?'gather':allied(target.owner)?'move':target.owner!==player?'attack':
      target.buildLeft?'build':repair?'repair':target.type==='farm'?'gather':'move'
    if(type==='repair'){
      const summary=repairSummary(target,land.length)
      if(summary)notice(summary.text.replaceAll('\n',' · '),5000)
    }
    const actors=type==='attack'?land.filter(u=>!isTower(u)):land
    if(!actors.length)return notice(noAttack)
    const engage=type==='move'&&e.ctrlKey&&!actors.every(isTower)
    scene.confirm(hit,engage?'attack':type)
    send(type,{ids:actors.map(u=>u.id),engage,target:type==='move'?undefined:hit.id,x:hit.x,z:hit.z,append:(type==='build'||type==='move')&&e.shiftKey})
  }else{
    const picked=Math.hypot(u-x,v-y)>5?scene.rectangle(u,v,x,y,player):target?[target.id]:[]
    if(e.ctrlKey){
      const combined=new Set([...ids,...picked])
      ids=game.entities.filter(unit=>unit.owner===player&&'order'in unit&&combined.has(unit.id)).map(unit=>unit.id)
    }else ids=picked
    answer('select')
    refresh()
  }
}
canvas.ondblclick=e=>{
  if(!game||graphicsLost||building||e.button!==0||observer())return
  const hit=scene.pick(e.clientX,e.clientY)
  const target=game.entities.find(unit=>unit.id===hit.id&&unit.owner===player&&'order'in unit)
  if(!target)return
  const visible=new Set(scene.rectangle(0,0,innerWidth,innerHeight,player))
  ids=game.entities.filter(unit=>visible.has(unit.id)&&unit.type===target.type&&unit.transport===target.transport&&unit.warRaft===target.warRaft&&unit.hunter===target.hunter&&unit.unit===target.unit).map(unit=>unit.id)
  answer('select')
  refresh()
}
let lastGroup
function resetInput(){
  cancelLanding()
  signals.cancel()
  lastGroup=null
  endGesture()
}
window.addEventListener('blur',resetInput)
document.addEventListener('visibilitychange',resetInput)
window.addEventListener('keydown',e=>{
  if(graphicsLost||scene.contextLost()||document.querySelector('dialog[open]'))return
  if(e.key==='Escape'&&game?.winner==null){aimFlight(null);cancelLanding();signals.cancel();endGesture();setRally(null);setTarget(false);scene.preview(null);notice('')}
  if(!game)return
  const code=gameKey(e)
  if(!code)return
  if((code==='Comma'||code==='Period')&&canTurnSite(building)&&
      (building!=='airfield'||game.aviation>=2)&&!observer()&&!replay.active()&&game.winner==null){
    e.preventDefault()
    scene.siteTurn((scene.siteTurn()+(code==='Comma'?1:23))%24)
    return
  }
  if(code==='PageUp'&&!$('history-open').hidden&&!replay.active()){
    e.preventDefault()
    journal.show()
    return
  }
  if(/^Digit[0-9]$/.test(code))return groupAction(code.slice(-1),e)
  lastGroup=null
  if(code===bindings.town){
    e.preventDefault()
    const base=game.entities.find(t=>(observer()||t.owner===player)&&isTown(t.type))
    if(base){scene.center.set(base.x,0,base.z);ids=[base.id];refresh()}
    return
  }
  if(replay.active()||observer()||game.winner!=null)return
  if(code===bindings.abandon&&ids.length===1&&game.entities.some(site=>site.id===ids[0]&&site.owner===player&&site.buildLeft)){
    e.preventDefault()
    send('abandon')
  }
  for(const [kind,button] of invocationButtons){
    if(code!==bindings[kind]||!button.isConnected)continue
    e.preventDefault()
    if(!button.disabled){
      endGesture()
      button.click()
    }
    return
  }
  for(const action of ['guard','stop','patrol','cry','formation','behaviour','trainVillager','advanceAge','cancelJob']){
    if(code!==bindings[action]||!$(action))continue
    e.preventDefault()
    endGesture()
    if(action==='formation'||action==='behaviour'){
      $(action).focus()
      $(action).showPicker?.()
    }else $(action).click()
  }
})
