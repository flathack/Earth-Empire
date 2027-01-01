import {reconPreset,reconReady,validRecon} from '../web/recon.js'
import {createHash} from 'node:crypto'
import {validFlights,validFlightCancel} from './flights.js'
import {validHunters} from './hunters.js'
import {palisadesPreset,palisadesReady,nextCasts,validPalisadesOrder} from '../web/palisades.js'
import {flamingPreset} from '../web/flaming.js'
import {validCover} from './camouflage.js'
import {camouflageWait} from '../web/camouflage.js'
import {emissaryRadius} from '../web/emissaries.js'
import {insurancePreset} from '../web/insurance.js'
import {insuredPrice} from './insurance.js'
import {explorationPreset,surveyRadius} from '../web/civic.js'
import {metallurgyPreset,validShift} from '../web/metallurgy.js'
import {validQueueEdit} from '../web/production.js'
import {hasWater,isGenerated} from '../web/terrain-rules.js'
import {buildingHealth} from '../web/building-stats.js'
import {cavalryById} from '../web/stable.js'
import {fieldMinimum,fieldReach,housingVersion,buildTicks,buildPrice,checkSite,validRunway,validSiteTurn,continentalAirfield} from '../web/construction.js'
import {automaticLanding} from '../web/cargo.js'
import {validBehaviours} from './behaviour.js'
import {wallLine,fortSupported} from '../web/forts.js'
import {validForts} from './forts.js'
import {isWonder,arenaVersion,wonderRevision} from '../web/wonders.js'
import {initialStances,coalitionWinner} from '../web/diplomacy.js'
import {activeMask,queuePrice} from './sim.js'
import {siegeById,siegeFor} from '../web/siege.js'
import {validScenario} from './scenarios.js'
import {specialist,templeTraining} from '../web/faith.js'
import {validFaith} from './faith.js'
import {validCivilizations} from './civilizations.js'
import {troopTraining} from '../web/civilizations.js'
import {citizenHealth} from './medicine.js'
import {appliesToPlayer,available,enabled,techById} from '../web/research.js'
import {validNavy} from './navy.js'
import {validHolds} from './transport.js'
import {attributes,levels,line,combatValue} from '../web/attributes.js'
import {catalogue} from '../web/army.js'
import {validCry} from './battle-cry.js'
import {warriors,strategists,isStrategist,isHero,warriorRank,nextWarrior} from '../web/warriors.js'
import {plainsLayout,generatedMap} from './plains.js'
import {validTeams} from './lobby.js'
import {pack,roster as packRoles} from './roster.js'
import {renameSync,writeFileSync} from 'node:fs'
import {checksum,rules} from './replay.js'
import {kernel} from '../web/kernel.js'
import {settingsFor} from '../web/epochs.js'

export const interval=kernel.save_interval(),slots=kernel.save_slots(),version=kernel.save_version()
export class IncompatibleSave extends Error {}

// Read old rooms without role metadata, but never silently turn a recorded
// computer into a claimable seat or attach a saved key to a closed slot.
function validRoster({lobby,roles,game,seats,solo,replay}){
  const initial=replay?.initial?.game?.roles
  if(roles===undefined&&game.roles===undefined&&initial===undefined)
    return !(game.settings?.difficulty&&(solo||game.teams))
  const waiting=lobby!==undefined
  const list=waiting?roles:game.roles
  if(!Array.isArray(list)||list.length!==seats.length)return false
  if(solo){
    if(roles!==undefined||(replay&&JSON.stringify(initial)!==JSON.stringify(list)))return false
  }else if(waiting){
    if(game.roles!==undefined||initial!==undefined)return false
  }else if(roles!==undefined||(replay&&JSON.stringify(initial)!==JSON.stringify(list)))return false
  const hasTeams=!waiting&&validTeams(game.teams,seats.length)
  const flags=(waiting?1:0)|(solo?2:0)|(hasTeams?4:0)|(seats[1]==='computer'?8:0)
  const keyMask=seats.reduce((m,key,i)=>typeof key==='string'&&key?m|(1<<i):m,0)
  const nullMask=seats.reduce((m,key,i)=>key===null?m|(1<<i):m,0)
  return !!kernel.lobby_roster_valid(flags,seats.length,packRoles(list),hasTeams?pack(game.teams):0,keyMask,nullMask)
}

// IDs follow earth-sim::save_revision. A missing field denotes the original
// behaviour. Only this absence maps to zero at the WASM boundary.
const revisions=['movement','construction','harvest','hunting','fishing','mapGenerator','ballistics','transport','foraging','shipyard','attributes','ward','medicine','faith','scenario','diplomacy','wonders','forts','heroes','siege','navy','stable','contactVision','marchRouting','volley','submarines','aviation','shoreSites','housing','mapShapeVersion','footPace']
const errors=['Bewegungsversion','Bauversion','Simulationsversion','Jagdversion','Fischfangversion','Kartenversion','Geschossversion','Transportversion','Sammelforschungsversion','Hafenreparaturversion','Attributversion','Schutzradiusversion','Medizinversion','Tempelversion','Szenarioversion','Diplomatieversion','Wunderversion','Befestigungsversion','Heldenversion','Belagerungsversion','Marineversion','Stallversion','Sichtversion','Marschversion','Trefferversion','Werftversion','Luftfahrtversion','Küstenbauversion','Wohnhausversion','Kartenformversion','Fußgängerversion']
function revision(game,key){
  const n=key==='mapGenerator'?game.mapGenerator?.version:game[key]
  if(n===undefined)return 0
  return Number.isInteger(n)&&n>0&&n<=0xffffffff?n:-1
}

function components(game){
  // Older v2 manifests predate these optional components.
  const keys=revisions.filter(key=>!['ballistics','transport','foraging','shipyard','attributes','ward','medicine','faith','scenario','diplomacy','wonders','forts','heroes','siege','navy','stable','contactVision','marchRouting','volley','submarines','aviation','shoreSites','housing','mapShapeVersion','footPace'].includes(key)||game[key]!==undefined)
  return Object.fromEntries(keys.map(key=>[key,revision(game,key)]).concat([
    ['orders',1],['cargo',1],['research',1],['ai',1],['timers',1],
  ]))
}

function manifest(payload,bytes){
  return {profile:payload.game.settings?.profile??'EE',rules,components:components(payload.game),
    checksum:createHash('sha256').update(bytes).digest('hex')}
}

function validateTimeline(game,replay){
  const start=replay?replay.initial?.game?.tick:game.tick
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(game.tick)||
    !kernel.save_tick(start,start,game.tick,false))throw new IncompatibleSave('Ungültiger Spielzeitpunkt')
  if(!replay){
    if(game.players.some(p=>p?.reconCast!==undefined))throw new IncompatibleSave('Aufklärung ohne Verlauf')
    if(game.players.some(p=>p?.palisadeCasts!==undefined))throw new IncompatibleSave('Palisaden ohne Verlauf')
    return
  }
  const casts=new Map(),scouts=new Map()
  for(const name of ['orders','checks']){
    const entries=replay[name]
    if(!Array.isArray(entries))throw new IncompatibleSave('Unvollständige Wiederholung')
    let previous=start
    for(const [i,entry] of entries.entries()){
      if(!Number.isSafeInteger(entry?.tick)||!kernel.save_tick(previous,entry.tick,game.tick,name==='checks'&&i>0))
        throw new IncompatibleSave('Ungültige Reihenfolge der Wiederholung')
      if(name==='orders'&&(!Number.isInteger(entry.player)||entry.player<0||
          entry.player>=game.players.length||typeof entry.cmd?.type!=='string'))
        throw new IncompatibleSave('Ungültiger Spielbefehl')
      if(name==='orders'&&entry.cmd.type==='cancelFlight'&&
        (!(game.aviation>=2)||!validFlightCancel(entry.cmd,entry.tick)))
        throw new IncompatibleSave('Ungültiger Flugplatzabbruch')
      if(name==='orders'&&['dequeue','trainFive'].includes(entry.cmd.type)&&!validQueueEdit(entry.cmd))
        throw new IncompatibleSave('Ungültiger Warteschlangenbefehl')
      if(name==='orders'&&['heal','cry','conscript'].includes(entry.cmd.type)){
        const {ids,target}=entry.cmd
        const allowed=entry.cmd.type==='conscript'?game.scenario===4&&entry.player===0&&ids?.[0]===game.mission?.consul:
          game.heroes===5||game.heroes===4&&entry.cmd.type==='cry'
        if(!allowed||!Array.isArray(ids)||ids.length!==1||!Number.isSafeInteger(ids[0])||
          !Number.isSafeInteger(target)||target<=0||target===ids[0])
          throw new IncompatibleSave('Ungültiger Heldenbefehl')
      }
      if(name==='orders'&&entry.cmd.siteTurn!==undefined&&
        (entry.cmd.type!=='build'||entry.cmd.target!==undefined||!validSiteTurn(entry.cmd.siteTurn,entry.cmd.kind)))
        throw new IncompatibleSave('Ungültige Gebäudeausrichtung')
      if(name==='orders'&&entry.cmd.runway!==undefined&&
        (entry.cmd.type!=='build'||!validRunway(entry.cmd.runway,entry.cmd.kind,game.aviation)))
        throw new IncompatibleSave('Ungültige Ausrichtung der Landebahn')
      if(name==='orders'&&entry.cmd.type==='recon'){
        const {player,tick,cmd}=entry
        if(game.players[player]?.recon!==1||!validRecon(cmd)||!reconReady(scouts.get(player),tick))
          throw new IncompatibleSave('Ungültiger Aufklärungsbefehl')
        scouts.set(player,{tick,id:cmd.ids[0]})
      }
      if(name==='orders'&&entry.cmd.type==='palisades'){
        const {player,tick,cmd}=entry
        if(game.players[player]?.palisades!==1||!validPalisadesOrder(cmd)||!palisadesReady(casts.get(player),tick))
          throw new IncompatibleSave('Ungültiger Palisadenbefehl')
        casts.set(player,nextCasts(casts.get(player),tick,cmd.ids[0]))
      }
      if(name==='orders'&&entry.cmd.type==='openGate'){
        const cmd=entry.cmd
        if(![3,4].includes(game.forts)||cmd.kind!=='gate'||cmd.target!==undefined||
          !Array.isArray(cmd.ids)||cmd.ids.length!==1||!Number.isSafeInteger(cmd.ids[0]))
          throw new IncompatibleSave('Ungültiger Torumbau')
      }
      if(name==='orders'&&entry.cmd.type==='wallLine'){
        const cmd=entry.cmd
        if(!fortSupported(game.forts)||cmd.version!==game.forts||!wallLine(cmd,{x:cmd.endX,z:cmd.endZ}).length)
          throw new IncompatibleSave('Ungültiger Mauerzug')
      }
      if(name==='orders'&&entry.cmd.type==='land'&&(!automaticLanding(game.transport)||
        !Number.isFinite(entry.cmd.x)||!Number.isFinite(entry.cmd.z)))
        throw new IncompatibleSave('Ungültiger Landebefehl')
      if(name==='orders'&&entry.cmd.type==='research'){
        const tech=techById.get(entry.cmd.kind)
        if(tech&&(!enabled(game,tech)||!appliesToPlayer(game.players[entry.player],tech)))throw new IncompatibleSave('Unzulässige Forschung in der Wiederholung')
      }
      previous=entry.tick
    }
  }
  game.players.forEach((p,seat)=>{
    if(replay.initial.game.players?.[seat]?.reconCast!==undefined||
      JSON.stringify(p?.reconCast)!==JSON.stringify(scouts.get(seat)))
      throw new IncompatibleSave('Ungültiger Aufklärungsverlauf')
    if(replay.initial.game.players?.[seat]?.palisadeCasts!==undefined||
      JSON.stringify(p?.palisadeCasts)!==JSON.stringify(casts.get(seat)))
      throw new IncompatibleSave('Ungültiger Palisadenverlauf')
  })
}

function validLevels(unit,n){
  return Number.isInteger(n)&&n>=0&&n<=0xffffffff&&kernel.attribute_steps(unit.object,n)>=0
}

function validAirfields(game){
  if(!validFlights(game))return false
  if(game.aviation!==undefined&&(game.scenario||![1,2,3,4].includes(game.aviation)||
    game.aviation===4&&!continentalAirfield(game.settings)||
    !kernel.airfield_available(game.aviation,game.settings?.endEpoch,game.settings?.profile==='AoC')))return false
  for(const site of game.entities??[]){
    if(!validRunway(site?.runway,site?.type,game.aviation))return false
    if(site?.type!=='airfield')continue
    const p=game.players[site.owner]
    if(!p||!Number.isInteger(site.owner)||
      !kernel.airfield_available(game.aviation??0,p.epoch,game.settings?.profile==='AoC')||
      !validFacility(game,site,p,0))return false
  }
  return true
}

function validFacility(game,site,p,maxQueue){
  return Array.isArray(site.queue)&&site.queue.length<=maxQueue&&site.rally===undefined&&
    site.buildTotal===buildTicks(site.type,p)&&Number.isInteger(site.buildLeft)&&
    site.buildLeft>=0&&site.buildLeft<=site.buildTotal&&(!site.planned||site.buildLeft>0)&&
    site.maxHp===buildingHealth(site.type,p)&&Number.isFinite(site.hp)&&site.hp>0&&
    site.hp<=site.maxHp&&!checkSite([],site.owner,site.type,site,game.settings,Infinity,game.aviation).error
}

function validYards(game){
  if(game.submarines!==undefined&&(game.scenario||![1,2,3,4].includes(game.submarines)||game.submarines>=3&&!isGenerated(game.settings)||
    game.submarines===4&&!continentalAirfield(game.settings)||
    !game.settings||game.settings.endEpoch<10||!hasWater(game.settings)))return false
  for(const site of game.entities??[]){
    if(site?.type!=='navalYard')continue
    const p=game.players[site.owner]
    if(!game.fishing||!p||!Number.isInteger(site.owner)||
      !kernel.yard_available(game.submarines??0,p.epoch,game.settings.profile==='AoC')||
      !validFacility(game,site,p,8))return false
  }
  return true
}

function validStable(game){
  if(game.entities===undefined)return game.stable===undefined
  const enabled=(game.stable===1||game.stable===2||game.stable===3)&&!game.scenario
  const allowed=u=>enabled&&game.stable>=u.revision
  if(game.stable!==undefined&&!enabled)return false
  const pending=new Set()
  for(const p of game.players){
    if(!Array.isArray(p?.upgrades??[]))return false
    const unlocked=new Set()
    for(const id of p?.upgrades??[]){
      const u=cavalryById.get(id)
      if(!u)continue
      const base=cavalryById.get(u.previous)
      if(!allowed(u)||!base||unlocked.has(id)||p.epoch<u.from||game.settings.startEpoch>=u.from||
        base.previous&&game.settings.startEpoch<base.from&&!unlocked.has(base.id))return false
      unlocked.add(id)
    }
    if(Object.keys(p?.improvements??{}).some(id=>cavalryById.has(id)&&!allowed(cavalryById.get(id))))return false
  }
  for(const site of game.entities){
    const p=game.players[site?.owner]
    const stable=site?.type==='stable'
    if(stable&&(!enabled||!p||p.epoch<3||!Array.isArray(site.queue)||
      site.buildTotal!==buildTicks('stable',p)||!Number.isInteger(site.buildLeft)||site.buildLeft<0||
      site.buildLeft>site.buildTotal||site.maxHp!==buildingHealth('stable',p)||
      !Number.isFinite(site.hp)||site.hp<=0||site.hp>site.maxHp))return false
    for(const e of [site,...(Array.isArray(site?.passengers)?site.passengers:[])]){
      const u=cavalryById.get(e?.unit)
      if(!u)continue
      const owner=game.players[e.owner]
      if(!allowed(u)||!owner||e.type!=='soldier'||!Number.isFinite(e.hp)||e.hp<=0||e.hp>e.maxHp||
        e.maxHp!==combatValue(owner,u,levels(game.settings.profile,owner,u),1,u.hp))return false
    }
    for(const job of Array.isArray(site?.queue)?site.queue:[]){
      const u=cavalryById.get(job?.unit)
      if(!stable&&!u)continue
      if(!stable||!u||!allowed(u)||site.buildLeft||site.planned||p.epoch<u.from)return false
      const known=t=>!t.previous||t.from<=game.settings.startEpoch||p.upgrades?.includes(t.id)
      let offer
      if(job.kind==='upgrade'){
        const key=site.owner+'/'+u.id
        if(!u.previous||known(u)||!known(cavalryById.get(u.previous))||pending.has(key)||job.trainedAs!==undefined)return false
        pending.add(key)
        offer=u.upgrade
      }else if(job.kind==='soldier'&&known(u)){
        let paid=u
        if(job.trainedAs!==undefined){
          if(job.trainedAs===u.id)return false
          while(paid.id!==job.trainedAs){
            if(!paid.previous||!p.upgrades?.includes(paid.id))return false
            paid=cavalryById.get(paid.previous)
          }
        }
        offer=troopTraining(p,paid)
      }
      if(!offer||job.total!==offer.ticks||!Number.isInteger(job.left)||job.left<1||job.left>job.total||
        !job.paid||Object.keys(job.paid).length!==Object.keys(offer.price).length||
        Object.entries(offer.price).some(([k,n])=>job.paid[k]!==n))return false
    }
  }
  return true
}

function validSiege(game){
  const allowed=siegeFor(game.siege),enabled=allowed.length>0&&!game.scenario
  if(game.siege!==undefined&&!enabled)return false
  for(const p of game.players??[]){
    if(!Array.isArray(p?.upgrades??[]))return false
    for(const u of siegeById.values()){
      if(p?.upgrades?.includes(u.id)&&(!allowed.includes(u)||!u.previous||p.epoch<u.from))return false
      if(!allowed.includes(u)&&p?.improvements?.[u.id]!==undefined)return false
    }
  }
  for(const e of game.entities??[]){
    if(e?.type==='siege'&&(!enabled||!game.players[e.owner]||!Array.isArray(e.queue)||
      e.buildTotal!==buildTicks('siege',game.players[e.owner])||!Number.isFinite(e.hp)||e.hp<=0||e.hp>e.maxHp))return false
    for(const unit of [e,...(Array.isArray(e?.passengers)?e.passengers:[])]){
      const type=siegeById.get(unit?.unit)
      if(!type)continue
      if(!allowed.includes(type)||unit.type!=='soldier'||!game.players[unit.owner]||
        !Number.isFinite(unit.hp)||unit.hp<=0||unit.hp>unit.maxHp)return false
    }
    for(const job of Array.isArray(e?.queue)?e.queue:[]){
      if(e.type!=='siege'&&!siegeById.has(job?.unit))continue
      const u=allowed.find(t=>t.id===job?.unit)
      const previous=job?.trainedAs
      let paid=u
      if(previous!==undefined){
        if(job.kind!=='soldier'||!['stone-launcher','field-gun'].includes(u?.gear)||previous===u.id)return false
        // A queue in a second workshop can outlast several consecutive upgrades.
        while(paid.id!==previous){
          if(!paid.previous||game.settings?.startEpoch>=paid.from||
             !game.players[e.owner].upgrades?.includes(paid.id))return false
          paid=siegeById.get(paid.previous)
        }
      }
      const offer=job?.kind==='upgrade'?u?.upgrade:job?.kind==='soldier'&&paid?troopTraining(game.players[e.owner],paid):null
      if(!enabled||e.type!=='siege'||!offer||job.total!==offer.ticks||!Number.isInteger(job.left)||
        job.left<1||job.left>job.total||!job.paid||Object.keys(job.paid).length!==Object.keys(offer.price).length||
        Object.entries(offer.price).some(([resource,n])=>job.paid[resource]!==n))return false
    }
  }
  return true
}

function validHeroes(game){
  const owners=new Set(),pending=new Set()
  const current=new Map()
  const lineFor=id=>isStrategist(id)?strategists:warriors
  for(const [owner,p] of (game.players??[]).entries()){
    for(const line of [warriors,strategists]){
      const rank=warriorRank(game,owner,line)
      if(Array.isArray(p?.upgrades)&&p.upgrades.some(id=>isHero(id)&&lineFor(id)===line)&&(!rank||game.scenario))return false
      if(rank)current.set(owner+':'+line[rank-3].id,line[rank-3])
    }
  }
  function reserve(owner,id){
    if(game.scenario||!Number.isInteger(owner)||!current.has(owner+':'+id)||owners.has(owner))return false
    owners.add(owner)
    return true
  }
  for(const e of game.entities??[]){
    if(!e)return false
    for(const unit of [e,...(Array.isArray(e.passengers)?e.passengers:[])]){
      if(!unit||!validCry(game,unit,unit!==e))return false
      if(unit.order?.type==='heal'&&(game.heroes!==5||unit!==e||!isStrategist(unit.unit)||
        !Number.isSafeInteger(unit.order.target)||unit.order.target<=0||unit.order.target===unit.id))return false
      const consul=game.scenario===4&&unit.id===game.mission?.consul
      if(unit.order?.type==='conscript'&&(!consul||unit!==e||!Number.isSafeInteger(unit.order.target)||
        unit.order.target<=0||unit.order.target===unit.id||!Number.isInteger(unit.order.left)||
        unit.order.left<1||unit.order.left>kernel.conscription_ticks()))return false
      if(consul){
        if(unit.type!=='soldier'||unit.owner!==0||unit.unit!=='caesar'||unit.maxHp!==kernel.warrior_hp(5)||
          !Number.isFinite(unit.hp)||unit.hp<=0||unit.hp>unit.maxHp)return false
        continue
      }
      if(!isHero(unit.unit))continue
      if(unit.type!=='soldier'||!reserve(unit.owner,unit.unit)||unit.maxHp!==current.get(unit.owner+':'+unit.unit).hp||
         !Number.isFinite(unit.hp)||unit.hp<=0||unit.hp>unit.maxHp)return false
    }
    for(const q of Array.isArray(e.queue)?e.queue:[]){
      if(!q)return false
      if(!isHero(q.unit)){
        const version=game.players[e.owner]?.civilization?.version
        if(q.trainedAs!==undefined&&e.type!=='siege'&&e.type!=='stable'&&
          !(e.type==='archery'&&version>=3)&&!(e.type==='barracks'&&version>=8)&&
          !(game.players[e.owner]?.insurance===1&&['archery','barracks'].includes(e.type)))return false
        continue
      }
      if(!['town','capital'].includes(e.type)||!Number.isInteger(e.owner)||game.scenario||
         !Number.isInteger(q.left)||q.left<1||q.left>q.total||!q.paid)return false
      if(q.kind==='upgrade'){
        const next=nextWarrior(game,e.owner,lineFor(q.unit))
        const key=e.owner+':'+q.unit
        if(pending.has(key)||next?.id!==q.unit||q.trainedAs!==undefined||
          q.total!==next.upgrade.ticks||Object.keys(q.paid).length!==1||q.paid.gold!==next.upgrade.price.gold)return false
        pending.add(key)
      }else{
        if(q.kind!=='soldier'||!reserve(e.owner,q.unit))return false
        const tier=current.get(e.owner+':'+q.unit)
        const paid=q.trainedAs===undefined?tier:lineFor(q.unit).find(w=>w.id===q.trainedAs)
        if(!paid||paid.from<game.settings.startEpoch||q.trainedAs!==undefined&&paid.from>=tier.from||
          q.total!==paid.ticks||Object.keys(q.paid).length!==2||
          Object.entries(paid.price).some(([k,n])=>q.paid[k]!==n))return false
      }
    }
  }
  return true
}

function validImprovements(game){
  if(!game.attributes||!game.settings)return game.players?.every(p=>p?.improvements===undefined&&!(p?.civilization?.version>=6))
  const profile=game.settings?.profile
  if(!['EE','AoC'].includes(profile)||!Array.isArray(game.players))return false
  const {byId}=catalogue(profile)
  for(const player of game.players){
    if(player?.improvements===undefined)continue
    const entries=player.improvements
    if(!entries||typeof entries!=='object'||Array.isArray(entries))return false
    for(const [root,entry] of Object.entries(entries)){
      const base=byId.get(root)
      if(!base||base.previous||!kernel.attribute_allowed(game.attributes,base.object)||!entry||!validLevels(base,entry.levels))return false
      if(entry.left===undefined){
        if(!entry.levels||entry.unit!==undefined||entry.kind!==undefined)return false
        continue
      }
      const unit=byId.get(entry.unit)
      if(!unit||line(profile,unit)!==root||!Number.isInteger(entry.left)||
          entry.left<=0||entry.left>kernel.attribute_ticks()||
          !kernel.attribute_next(unit.object,entry.levels,attributes.indexOf(entry.kind)))return false
    }
  }
  if(!Array.isArray(game.entities))return false
  function validHealth(e){
    if(!e||e.type!=='soldier')return true
    const unit=byId.get(e.unit)
    const player=game.players[e.owner]
    const ranks=levels(profile,player,unit)
    if(!ranks&&!(player?.civilization?.version>=6))return true
    if(!unit||e.maxHp!==combatValue(player,unit,ranks,1,unit.hp))return false
    return !(player?.civilization?.version>=6)||e.hp>0&&e.hp<=e.maxHp
  }
  return game.entities.every(e=>validHealth(e)&&
    (e?.passengers===undefined||Array.isArray(e.passengers)&&e.passengers.every(validHealth)))
}

function validProjectiles(game){
  if(game.projectiles===undefined)return true
  if(!game.ballistics||!['EE','AoC'].includes(game.settings?.profile)||!Array.isArray(game.projectiles))return false
  let previous=0
  return game.projectiles.every(shot=>{
    if(!shot||!Number.isInteger(shot.owner)||!game.players?.[shot.owner]||
       ![shot.id,shot.target].every(id=>Number.isSafeInteger(id)&&id>0&&id<game.nextId)||
       ![shot.sx,shot.sz,shot.x,shot.z].every(Number.isFinite)||
       !Number.isSafeInteger(shot.tick)||shot.tick<previous||shot.tick<1||shot.tick>game.tick||
       !Number.isSafeInteger(shot.due)||shot.due<=game.tick)return false
    previous=shot.tick
    const unit=catalogue(game.settings.profile).byId.get(shot.unit)
    const span=Math.hypot(shot.x-shot.sx,shot.z-shot.sz)
    // A dock can be targeted at the shore, up to 4 m from its 2 m footprint.
    if(!unit||siegeById.has(unit.id)&&!siegeFor(game.siege,game.settings.profile).includes(unit))return false
    const owner=game.players[shot.owner]
    // A projectile may cross the age boundary after it has left the bow.
    const object=shot.flaming===undefined?unit.object:kernel.flaming_object(shot.flaming,Math.min(owner.epoch,6),unit.object)
    if(shot.flaming!==undefined&&(shot.flaming!==1||owner.flaming!==1||!object))return false
    if(unit.object===513&&game.stable!==2&&game.stable!==3)return false
    if(shot.levels!==undefined){
      if(!game.attributes||!validLevels(unit,shot.levels))return false
      const now=levels(game.settings.profile,game.players[shot.owner],unit)
      if(attributes.some((_,i)=>kernel.attribute_rank(shot.levels,i)>kernel.attribute_rank(now,i)))return false
    }
    return span<=combatValue(game.players[shot.owner],unit,shot.levels,3,unit.range)+6+1e-8&&kernel.flight_ticks(object,span)===shot.due-shot.tick
  })
}

// A duplicate completion would compound harvesting and building bonuses.
// Use the same prerequisites as a new order, independent of stored list order.
function validResearch(game){
  if(!Array.isArray(game.players))return false
  // Other server simulations may have only seat scores and no research.
  if(game.entities===undefined&&!game.settings&&!game.faith&&!game.disasters&&!game.medicine&&!game.ward&&!game.shipyard&&!game.foraging)
    return game.players.every(player=>player?.tech===undefined)
  if(!Array.isArray(game.entities))return false
  const pending=new Set()
  for(const player of game.players){
    if(!player)return false
    if(player.tech===undefined)continue // Original hand-axe flag.
    if(!Array.isArray(player.tech)||new Set(player.tech).size!==player.tech.length)return false
    for(const id of player.tech){
      const tech=techById.get(id)
      if(!tech||!enabled(game,tech)||!appliesToPlayer(player,tech)||!(player.epoch>=tech.epoch)||
        (tech.requires&&!player.tech.includes(tech.requires)))return false
    }
  }
  if(!validFaith(game))return false
  const health=game.medicine?game.players.map(citizenHealth):null
  for(const site of game.entities){
    if(site?.type==='hospital'&&(game.medicine!==1||!game.players[site.owner]?.tech||
      game.players[site.owner].epoch<3||!Array.isArray(site.queue)))return false
    if(health&&site?.owner>=0){
      const valid=unit=>unit&&(unit.type!=='villager'||(unit.maxHp===health[site.owner]&&unit.hp>0&&unit.hp<=unit.maxHp))
      if(!valid(site)||site.passengers!==undefined&&(!Array.isArray(site.passengers)||!site.passengers.every(valid)))return false
    }
    if(!site?.queue)continue
    if(!Array.isArray(site.queue))return false
    for(const job of site.queue){
      const tech=techById.get(job?.kind)
      if(specialist(job?.kind)||site.type==='temple'){
        const p=game.players[site.owner]
        const offer=specialist(job?.kind)?templeTraining(p,job.kind):null
        const ticks=offer?.ticks??tech?.ticks
        if(!ticks||site.type!=='temple'||site.buildLeft||site.planned||job.total!==ticks||job.unit!==undefined||
          !Number.isInteger(job.left)||job.left<1||job.left>ticks)return false
        if(offer&&p?.civilization?.version>=11){
          if(!job.paid||Object.keys(job.paid).length!==Object.keys(offer.price).length||
            Object.entries(offer.price).some(([resource,n])=>job.paid[resource]!==n))return false
        }else if(job.paid!==undefined)return false
      }
      if(site.type==='hospital'&&(!tech||site.buildLeft||site.planned||job.total!==tech.ticks||
        !Number.isInteger(job.left)||job.left<1||job.left>tech.ticks))return false
      if(tech?.fortRank&&(site.buildLeft||site.planned||job.total!==tech.ticks||job.paid!==undefined||
        job.unit!==undefined||!Number.isInteger(job.left)||job.left<1||job.left>tech.ticks))return false
      if(!tech)continue
      const player=game.players[site.owner],key=site.owner+'/'+tech.id
      if(!player||pending.has(key)||!enabled(game,tech)||
        (site.type==='capital'?'town':site.type)!==tech.site)return false
      if(player.tech){
        if(!available(player,tech))return false
      }else if(tech.id!=='research'||player.researched)return false
      pending.add(key)
    }
  }
  return true
}

function validDiplomacy(game,replay){
  const origin=replay?.initial?.game
  if(!game.diplomacy)return [game,origin].every(g=>g?.stances===undefined&&(g?.victors===undefined||g?.wonderVictory))&&
    !replay?.orders.some(o=>o.cmd.type==='diplomacy')
  if(!origin||!game.teams||!game.roles||!Array.isArray(game.stances)||origin.victors!==undefined)return false
  const rows=initialStances(game.teams)
  if(JSON.stringify(rows)!==JSON.stringify(origin.stances))return false
  const participants=game.roles.reduce((mask,r,i)=>['human','computer'].includes(r)?mask|(1<<i):mask,0)
  for(const {cmd,player} of replay.orders){
    if(cmd.type!=='diplomacy')continue
    if(cmd.version!==1||!Array.isArray(cmd.gifts)||!Number.isInteger(cmd.mask)||cmd.mask<0||cmd.mask>255||
      rows[player]===cmd.mask||game.roles[player]!=='human'||
      kernel.diplomacy_set(rows.length,participants,player,rows[player],cmd.mask,!!game.settings?.lockTeams)<0)return false
    rows[player]=cmd.mask
  }
  if(JSON.stringify(rows)!==JSON.stringify(game.stances))return false
  if(game.winner===null||game.winner===-1)return game.victors===undefined
  if(game.wonderVictory)return true
  const alive=activeMask(game)
  return game.victors===alive&&game.winner>=0&&coalitionWinner(rows,alive)===game.winner
}

function validWonders(game){
  if(game.wonders===2&&(game.scenario||!continentalAirfield(game.settings)))return false
  const n=game.players.length
  for(const e of game.entities??[]){
    if(e.arena!==arenaVersion(e.type,game.wonders))return false
    if(!isWonder(e.type))continue
    if(e.arena&&checkSite([],e.owner,e.type,e,game.settings,Infinity,game.aviation,game.wonders).error)return false
    if(!wonderRevision(game.wonders)||!Number.isInteger(e.owner)||!game.players[e.owner]||
       e.buildTotal!==buildTicks(e.type,game.players[e.owner])||!Number.isInteger(e.buildLeft)||e.buildLeft<0||e.buildLeft>e.buildTotal||
       !kernel.wonder_unlocked(game.settings.startEpoch,game.players[e.owner].epoch))return false
  }
  if(!game.settings?.wonderTarget)return game.wonderClocks===undefined&&game.wonderVictory===undefined
  const clocks=game.wonderClocks,limit=game.settings.wonderSeconds*10
  if(!wonderRevision(game.wonders)||!Array.isArray(clocks)||clocks.length>n)return false
  const seen=new Set()
  for(const clock of clocks){
    if(!Number.isInteger(clock?.members)||clock.members<=0||clock.members>=1<<n||seen.has(clock.members)||
       !Number.isInteger(clock.elapsed)||clock.elapsed<0||clock.elapsed>Math.min(game.tick,limit))return false
    seen.add(clock.members)
  }
  const finished=clocks.find(c=>c.elapsed===limit)
  if(!finished)return game.wonderVictory===undefined
  return game.wonderVictory===true&&game.victors===finished.members&&game.winner===31-Math.clz32(finished.members&-finished.members)
}

export function checkSave(data){
  if(!data||![1,version].includes(data.version)||!Array.isArray(data.seats)||
    !Array.isArray(data.game?.players)||data.seats.length!==data.game.players.length||
    data.seats.length<1||data.seats.length>8||data.version===1&&data.format!==undefined)
    throw new IncompatibleSave('Unbekannte Spielstandversion')
  if(data.replay&&data.replay.rules!==rules)throw new IncompatibleSave('Unbekannte Simulationsversion')
  const {lobby,seats,game,replay}=data
  // A changed profile also invalidates dependent rules such as AoC temple
  // research. Report the envelope mismatch before interpreting those rules.
  if(data.version===version&&(data.format?.rules!==rules||data.format.profile!==(game.settings?.profile??'EE')))
    throw new IncompatibleSave('Regelprofil passt nicht zum Spielstand')
  if(lobby!==undefined&&(data.solo||game.tick!==0||game.teams!==undefined||
      !validTeams(lobby,seats.length)||replay?.orders?.length))
    throw new IncompatibleSave('Ungültige Lobby')
  if(game.teams!==undefined||replay?.initial?.game?.teams!==undefined){
    if(data.solo||!validTeams(game.teams,seats.length)||new Set(game.teams).size<2||
       (replay&&JSON.stringify(game.teams)!==JSON.stringify(replay.initial?.game?.teams)))
      throw new IncompatibleSave('Ungültige Teamzuordnung')
  }
  if(!validRoster(data))throw new IncompatibleSave('Ungültige Platzvergabe')
  validateTimeline(game,replay)
  const origin=replay?replay.initial.game:game
  if([game,origin].some(g=>g.faith===2&&g.settings?.profile!=='AoC'))
    throw new IncompatibleSave('Unbekannte Tempelversion für das Profil')
  for(const [id,key] of revisions.entries()){
    if(!kernel.save_revision(id,revision(game,key),revision(origin,key)))
      throw new IncompatibleSave('Unbekannte '+errors[id])
  }
  if(game.volley&&game.scenario||game.winner===-1&&
    (!game.volley||!game.tick||game.victors!==undefined||game.wonderVictory||activeMask(game)))
    throw new IncompatibleSave('Ungültiges Unentschieden')
  if(!validDiplomacy(game,replay))throw new IncompatibleSave('Ungültige Diplomatie')
  if(!validScenario(data))throw new IncompatibleSave('Ungültiges Szenario')
  const settings=data.game.settings
  const initial=data.replay?.initial?.game?.settings
  for(const snapshot of [game,replay?.initial?.game]){
    if(!snapshot)continue
    for(const [seat,p] of snapshot.players.entries()){
      // Old matches of the same preset have no flag in either snapshot.
      if(p?.metallurgy!==game.players[seat]?.metallurgy||p?.metallurgy!==undefined&&
        (p.metallurgy!==1||!metallurgyPreset(snapshot.settings?.profile,p.civilization?.preset)))
        throw new IncompatibleSave('Ungültige Metallurgie')
      if(p?.flaming!==game.players[seat]?.flaming||p?.flaming!==undefined&&
        (p.flaming!==1||!(snapshot.faith>=7&&snapshot.ballistics)||!flamingPreset(snapshot.settings?.profile,p.civilization?.preset)))
        throw new IncompatibleSave('Ungültige Brandpfeile')
      if(p?.camouflage!==game.players[seat]?.camouflage||p?.camouflage!==undefined&&
        (p.camouflage!==1||!camouflageWait(snapshot.settings?.profile,p.civilization?.preset)))
        throw new IncompatibleSave('Ungültige Tarnung')
      if(p?.emissaries!==game.players[seat]?.emissaries||p?.emissaries!==undefined&&
        (p.emissaries!==1||!emissaryRadius(snapshot.settings?.profile,p.civilization?.preset)))
        throw new IncompatibleSave('Ungültige Gesandte')
      if(p?.insurance!==game.players[seat]?.insurance||p?.insurance!==undefined&&
        (p.insurance!==1||!insurancePreset(snapshot.settings?.profile,p.civilization?.preset)))
        throw new IncompatibleSave('Ungültige Versicherung')
      if(p?.exploration!==game.players[seat]?.exploration||p?.exploration!==undefined&&
        (p.exploration!==1||!explorationPreset(snapshot.settings?.profile,p.civilization?.preset)))
        throw new IncompatibleSave('Ungültige Erkundung')
      if(p?.recon!==game.players[seat]?.recon||p?.recon!==undefined&&
        (p.recon!==1||!reconPreset(snapshot.settings?.profile,p.civilization?.preset)))
        throw new IncompatibleSave('Ungültige Aufklärung')
      if(p?.palisades!==game.players[seat]?.palisades||p?.palisades!==undefined&&
        (p.palisades!==1||!palisadesPreset(snapshot.settings?.profile,p.civilization?.preset)))
        throw new IncompatibleSave('Ungültige Palisaden')
    }
    if(snapshot.surveys!==undefined&&(!snapshot.tick||!Array.isArray(snapshot.surveys)||snapshot.surveys.some(s=>{
      const p=snapshot.players[s?.owner]
      return p?.exploration!==1||!Number.isFinite(s.x)||!Number.isFinite(s.z)||
        s.radius!==surveyRadius(snapshot.settings.profile,p.civilization.preset,6,'town')
    })))throw new IncompatibleSave('Ungültige Geländeaufdeckung')
    for(const entity of snapshot.entities??[]){
      const p=snapshot.players[entity.owner]
      if(!validCover(snapshot,entity))throw new IncompatibleSave('Ungültige Tarnzeit')
      if(entity.insured!==undefined&&!insuredPrice(snapshot,entity)||
        Array.isArray(entity.passengers)&&entity.passengers.some(u=>u?.insured!==undefined&&!insuredPrice(snapshot,u)))
        throw new IncompatibleSave('Ungültige Versicherungsgrundlage')
      if(entity.metalShift!==undefined&&(!entity.buildLeft||
        !validShift(p,buildPrice(entity.type,p,snapshot.forts),entity.metalShift)))
        throw new IncompatibleSave('Ungültige Bauzahlung')
      for(const job of entity.queue??[])if(job.metalShift!==undefined&&
        (!p||!validShift(p,queuePrice(snapshot,entity.owner,job),job.metalShift)))
        throw new IncompatibleSave('Ungültige Metallzahlung')
      const a=entity.order,n=a?.routeSlices
      if(a?.flaming!==undefined&&(a.flaming!==1||a.type!=='attack'||p?.flaming!==1||entity.type!=='soldier'||
        !kernel.flaming_object(1,6,catalogue('AoC').byId.get(entity.unit)?.object??0)))
        throw new IncompatibleSave('Ungültiger Brandpfeilauftrag')
      if(n!==undefined&&(snapshot.marchRouting!==3||a.type!=='move'||!Number.isInteger(n)||n<1||n>kernel.terrain_slice_limit(snapshot.settings.mapSize)))
        throw new IncompatibleSave('Ungültiger Marschfortschritt')
    }
    if(!validStable(snapshot))throw new IncompatibleSave('Ungültiger Stall oder Reiter')
    if(!validSiege(snapshot))throw new IncompatibleSave('Ungültige Belagerungswerkstatt')
    if(!validHeroes(snapshot))throw new IncompatibleSave('Ungültiger Held')
    if(!validForts(snapshot))throw new IncompatibleSave('Ungültige Befestigung')
    if(snapshot.housing&&(snapshot.scenario||!continentalAirfield(snapshot.settings)))
      throw new IncompatibleSave('Ungültige Wohnhauskarte')
    if(snapshot.mapShapeVersion!==undefined&&(snapshot.scenario||snapshot.settings?.mapShape===undefined)||
      snapshot.settings?.mapShape!==undefined&&(snapshot.scenario||snapshot.mapShapeVersion!==kernel.map_shape_version()))
      throw new IncompatibleSave('Unbekannte Kartenformversion')
    const plots=new Map()
    for(const e of snapshot.entities??[]){
      if(e.type==='farm'&&snapshot.housing>=6){
        const id=e.granary
        if(!Number.isSafeInteger(id)||id<=0||id>=e.id)throw new IncompatibleSave('Ungültiger Feldspeicher')
        if(!plots.has(id))plots.set(id,{store:snapshot.entities.find(s=>s.id===id),count:0})
        const group=plots.get(id),s=group.store
        const range=s&&Math.hypot(e.x-s.x,e.z-s.z)
        if(++group.count>8||s&&(s.type!=='granary'||s.owner!==e.owner||s.buildLeft||
           range<fieldMinimum(s,snapshot.housing)-1e-9||range>fieldReach(s,snapshot.housing)))
          throw new IncompatibleSave('Ungültiger Feldspeicher')
      }
      // A store may have been destroyed since construction. An empty
      // neighbour list isolates the terrain check from its former owner.
      const error=e.housing&&checkSite([],e.owner,e.type,e,snapshot.settings,Infinity,snapshot.aviation,snapshot.wonders,snapshot.housing).error
      if(e.housing!==housingVersion(e.type,snapshot.housing)||
        error&&!(e.type==='farm'&&error==='granary'))
        throw new IncompatibleSave(e.type==='barracks'?'Ungültige Kaserne':e.type==='house'?'Ungültiges Wohnhaus':'Ungültiger Gebäudegrundriss')
    }
    if(!validWonders(snapshot))throw new IncompatibleSave('Ungültiger Wunderstand')
    if(!validImprovements(snapshot))throw new IncompatibleSave('Ungültige Einheitenverbesserung')
    if(!validResearch(snapshot))throw new IncompatibleSave('Ungültiger Forschungsstand')
    if(!validNavy(snapshot))throw new IncompatibleSave('Ungültiges Kriegsfloß')
    if(!validHolds(snapshot))throw new IncompatibleSave('Ungültige Transportladung')
    if(!validBehaviours(snapshot))throw new IncompatibleSave('Ungültiges Einheitenverhalten')
    if(!validProjectiles(snapshot))throw new IncompatibleSave('Ungültiges Geschoss')
    try{
      const map=snapshot.mapGenerator
      if((snapshot.contactVision||snapshot.marchRouting)&&!(snapshot.settings?.mapType==='generated'&&snapshot.settings.mapSize>=6))throw Error()
      if(snapshot.settings?.mapType==='generated'){
        const s=settingsFor(snapshot.settings,undefined,seats.length)
        if(snapshot.settings.terrainVersion!==s.terrainVersion||snapshot.settings.resourceVersion!==s.resourceVersion||
           snapshot.settings.mapPlayers!==seats.length||JSON.stringify(generatedMap(s).generator)!==JSON.stringify(map))throw Error()
      }else if(snapshot.settings?.mapType==='plains'){
        const {generator}=plainsLayout(seats.length,snapshot.settings.seed)
        if(map?.version!==generator.version||map.state!==generator.state)throw Error()
      }else if(map!==undefined)throw Error()
    }catch{throw new IncompatibleSave('Karte passt nicht zum Spielstand')}
    if(snapshot.shoreSites&&(snapshot.scenario||!isGenerated(snapshot.settings)||!hasWater(snapshot.settings)))
      throw new IncompatibleSave('Küstenbau ohne generierte Wasserkarte')
    if(snapshot.navy===3&&(!isGenerated(snapshot.settings)||!hasWater(snapshot.settings)))
      throw new IncompatibleSave('Unbekannte Marineversion')
    if(snapshot.transport===6&&(snapshot.scenario||!isGenerated(snapshot.settings)||!hasWater(snapshot.settings)))
      throw new IncompatibleSave('Unbekannte Transportversion')
    if(snapshot.fishing>=2&&(snapshot.scenario||!isGenerated(snapshot.settings)||!hasWater(snapshot.settings)||snapshot.fishing<6&&snapshot.settings.endEpoch<11))
      throw new IncompatibleSave('Unbekannte Fischfangversion')
    if(snapshot.entities?.some(site=>!validSiteTurn(site?.siteTurn,site?.type)))
      throw new IncompatibleSave('Ungültige Gebäudeausrichtung')
    if(!validAirfields(snapshot))throw new IncompatibleSave('Ungültiger Flugplatz')
    if(!validYards(snapshot)||!validHunters(snapshot))throw new IncompatibleSave('Ungültige Marinewerft')
  }
  if(!validCivilizations(data))throw new IncompatibleSave('Ungültige Zivilisation')
  if(settings!==undefined||initial!==undefined)try{
    if(!settings||data.replay&&!initial)throw Error()
    const current=settingsFor(settings)
    // Older drop-in saves included the creator's unused AI preference.
    if(!data.solo&&(current.speed??1)!==1)throw Error()
    if((current.lockTeams||current.lockObservers)&&(data.solo||!lobby&&!game.teams))throw Error()
    if(current.lockObservers&&(data.roles??game.roles)?.includes('observer'))throw Error()
    if(current.lockTeams&&(lobby??game.teams).some((team,i)=>team!==i))throw Error()
    if(data.replay&&JSON.stringify(current)!==JSON.stringify(settingsFor(initial)))throw Error()
  }catch{
    throw new IncompatibleSave('Regelprofil passt nicht zum Spielstand')
  }
  if(data.version===version){
    const {format,...payload}=data
    const expected=components(game)
    if(!format.components||Object.keys(format.components).length!==Object.keys(expected).length||
      Object.entries(expected).some(([key,value])=>format.components[key]!==value))
      throw new IncompatibleSave('Unbekannte Datenversion im Spielstand')
    if(format.checksum!==checksum(payload))
      throw new IncompatibleSave('Spielstand beschädigt. Prüfsumme stimmt nicht überein.')
  }
}

function atomic(file,text){
  writeFileSync(file+'.tmp',text,{mode:0o600})
  renameSync(file+'.tmp',file)
}

function savePayload(data){
  if(![1,version].includes(data.version))throw new IncompatibleSave('Unbekannte Spielstandversion')
  // Only the file envelope changes during migration. The simulation and
  // replay retain their old fields, property order and checkpoint hashes.
  const payload={...data,version}
  delete payload.format
  return payload
}

export function encodeMatch(data){
  const payload=savePayload(data)
  return {payload,format:manifest(payload,JSON.stringify(payload))}
}

// The digest and the private Rust channel consume exactly the same UTF-8 bytes.
export function encodeCommit(data){
  const payload=savePayload(data)
  const bytes=Buffer.from(JSON.stringify(payload))
  return {bytes,format:JSON.stringify(manifest(payload,bytes))}
}

export function saveMatch(file,data,rotate=false){
  const {payload,format}=encodeMatch(data)
  const text=JSON.stringify({...payload,format})
  const slot=rotate?kernel.save_slot(data.game.tick):0
  atomic(file,text)
  if(slot)atomic(file+'.auto-'+slot,text)
}
