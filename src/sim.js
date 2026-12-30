import {flamingBow} from '../web/flaming.js'
import {updateCover} from './camouflage.js'
import {concealed} from './emissaries.js'
import {settleLoss} from './insurance.js'
import {metalShift,shiftPrice} from '../web/metallurgy.js'
import {productionOrder,validQueueEdit} from '../web/production.js'
import {cavalryById} from '../web/stable.js'
import {warRaft,frigates,frigateStatsFor,frigateUpgrade} from '../web/navy.js'
import {navalOrder,navalStep,refitFleet} from './navy.js'
import {isTower} from '../web/tower-cargo.js'
import {operationalDock} from '../web/shipyard.js'
import {setBehaviour,automaticPost,retreat,chooseContact,contactIndex} from './behaviour.js'
import {isWonder} from '../web/wonders.js'
import {planWall,defend,openGate} from './forts.js'
import {fortScale,fortIshtar,fortAvailable,fortLatest,fortSupported,isFort} from '../web/forts.js'
import {wonderStep} from '../web/wonder-effects.js'
import {advanceWonders} from './wonders.js'
import {startScenario,advanceScenario} from './scenarios.js'
import {checkScenario,scenarioSettings} from '../web/scenarios.js'
import {ferryUpgrade,ferryStats,hasRefits} from '../web/cargo.js'
import {board,disembark,orderLanding,approachShore} from './transport.js'
import {launch,marineCommand,fish,refit} from './fishing.js'
import {citizenRange,modified,troopTraining,civilianTraining} from '../web/civilizations.js'
import {kernel} from '../web/kernel.js'
import {gather,mineOpen,replaceDepleted,yields} from './harvest.js'
import {startingMap,generatedMap} from './plains.js'
import {buildingHealth,isBuilding,scaledHealth} from '../web/building-stats.js'
import {mutual,coalitionWinner} from '../web/diplomacy.js'
import {transferTribute,resources} from '../web/tribute.js'
import {formations} from '../web/formations.js'
import {hasRiver,hasWater,isGenerated,landPoint,landSegment,terrainPath} from '../web/terrain-rules.js'
import {marchSlots} from '../web/march.js'
import {assignLane,shareBridge,crossingPoint} from './bridge.js'
import {traffic,reserve,formation} from './traffic.js'
import {moraleZones,moraleFor} from '../web/morale.js'
import {schedule,resume,removeSite,repair,construct} from './construction.js'
import {buildings,buildingCosts,buildPrice,buildTicks,repairCosts,footprint as radius,checkSite} from '../web/construction.js'
import {civic,isTown,staffCount,foundation,surveyRadius} from '../web/civic.js'
import {populate,nearestDepot,deposit} from './civic.js'
import {population,populationCost,isPlayerRole} from '../web/population.js'
import {quote,levels,combatValue} from '../web/attributes.js'
import {damage,downhillDamage,structureID} from './damage.js'
import {battleCry,cryStep} from './battle-cry.js'
import {canConscript} from '../web/conscription.js'
import {fieldCare} from './field-care.js'
import {healingState,warriors,strategists,isStrategist,warriorRank,canTrainWarrior,isHero,nextWarrior} from '../web/warriors.js'
import {siegeById} from '../web/siege.js'
import {catalogue,startUpgrades,productionOptions,canBuildRange,defaultTroop} from '../web/army.js'
import {equip,completeUpgrade,finishImprovements} from './army.js'
import {fireClass,specialist,specialists,templeTraining,faithHealth,faithSpeed} from '../web/faith.js'
import {cast,faithStep,updateClergy} from './faith.js'
import {medicalRank,citizenSpeed} from '../web/medicine.js'
import {citizenHealth,strengthen,heal} from './medicine.js'
import {technologies,techById,available,dockLevel,enabled} from '../web/research.js'
import {advancement,ageOrder,settingsFor} from '../web/epochs.js'
// River settlement scenario. All clocks are integer simulation ticks (10 Hz).
// EE catalogue IDs 308, 446, 439, 596 and 6. Costs and base HP come from
// the catalogue. Production uses a scenario speedup of 5x over nominal ms.
// Walking, harvesting, combat cadence, starting stocks and limits are tuning
// parameters pending measurements of full matches.
export const costs = {
  ...buildingCosts,
  priest:specialists.priest.price,prophet:specialists.prophet.price,
  boat:{wood:kernel.boat_wood()},
  transport:{wood:kernel.ferry_wood()},
  villager: { food: 50 },
  soldier: { food: 30, iron: 30 },
  research: { food: 100, wood: 100 },
}
export const duration = {priest:specialists.priest.ticks,prophet:specialists.prophet.ticks,transport:kernel.ferry_ticks(),boat:kernel.boat_ticks(),villager:56,soldier:64,research:80}
const health = { boat:kernel.boat_hp(0), villager:65, soldier:85 }
const mobile = e => specialist(e.type) || e.type === 'villager' || e.type === 'soldier'
const distance = (a,b) => Math.hypot(a.x-b.x, a.z-b.z)
const onMap = ({x,z},settings) => Number.isFinite(x) && Number.isFinite(z) &&
  landPoint(settings,x,z,.35)

function spawn(game, type, owner, x, z) {
  const maxHp = specialist(type)?faithHealth(game.players[owner],type):type==='villager'&&game.medicine?citizenHealth(game.players[owner]):
    isBuilding(type)?buildingHealth(type,game.players[owner],game.forts):health[type] ?? (type==='tree'?500:type==='berries'?2500:300000)
  const entity = { id: game.nextId++, type, owner, x, z, hp: maxHp, maxHp }
  if(type==='prophet')entity.power=100
  if(type==='boat')Object.assign(entity,{order:null,load:0,resource:'food'})
  else if (mobile(entity)) Object.assign(entity, { order:null, cooldown:0 })
  else if (owner >= 0) Object.assign(entity, { queue:[], buildLeft:0 })
  game.entities.push(entity)
  return entity
}

export function createGame(count=2,input,scenario) {
  if(scenario!==undefined){
    if(count!==2)throw new RangeError('scenario')
    checkScenario(scenario)
    input=scenarioSettings(scenario)
  }
  const settings=settingsFor(input,undefined,count)
  const layout=isGenerated(settings)?generatedMap(settings):startingMap(count,settings.seed)
  const game = { settings,movement:8,construction:2,harvest:scenario?1:2,hunting:1,fishing:1,ballistics:2,transport:5,foraging:1,shipyard:1,ward:1,medicine:1,faith:scenario?(settings.profile==='AoC'?2:1):8,attributes:2,tick:0, winner:null, players:[], entities:[], nextId:1 }
  if(!scenario){
    game.volley=1
    game.heroes=5
    game.stable=3
    game.siege=5
    game.navy=2
    game.wonders=1
    game.forts=fortLatest
    if(settings.wonderTarget)game.wonderClocks=[]
  }
  for (let i=0; i<count; i++) {
    const stock=settings.stock==='deathmatch'?
      {food:15000,wood:15000,stone:5000,gold:10000,iron:10000}:
      {food:1200,wood:550,stone:200,gold:500,iron:650}
    const tech=technologies.filter(t=>!t.fortRank&&t.epoch<settings.startEpoch).map(t=>t.id)
    const upgrades=startUpgrades(settings.profile,settings.startEpoch)
    game.players.push({...stock,epoch:settings.startEpoch,tech,upgrades,researched:tech.includes('research')})
    const troop=defaultTroop(settings.profile,game.players[i])
    for(const [type,x,z] of layout.camps[i]){
      const owner=type==='town'||type==='barracks'||type==='soldier'||type==='villager'?i:-1
      const entity=spawn(game,type,owner,x,z)
      if(type==='town')entity.staff=civic.town.min
      if(type==='soldier')equip(entity,troop)
    }
  }
  if(layout.generator)game.mapGenerator=layout.generator
  if(isGenerated(settings)&&settings.mapSize>=6){
    game.contactVision=1
    game.marchRouting=3
  }
  // Keep the original allocation sequence for camps and recruited units.
  let wildlife=-2
  for(const [type,x,z] of layout.resources){
    if(type==='fish'){
      const hp=kernel.fish_food()
      game.entities.push({id:wildlife--,type,owner:-1,x,z,hp,maxHp:hp})
    }else if(type==='deer'){
      const hp=kernel.deer_health()
      game.entities.push({id:wildlife--,type,owner:-1,x,z,home:x,hp,maxHp:hp})
    }else spawn(game,type,-1,x,z)
  }
  if(scenario)startScenario(game,structuredClone(scenario),spawn)
  return game
}

// Apply the lobby selection once, before the first tick. Preserve seat IDs,
// map resources and the entity allocator even when a starting army is absent.
export function withRoles(game,roles){
  if(game.tick!==0||game.roles!==undefined||!Array.isArray(roles)||roles.length!==game.players.length||
    game.players.some((_,i)=>!isPlayerRole(roles[i])&&roles[i]!=='closed'&&roles[i]!=='observer'))
    throw new RangeError('seat roles')
  const match=structuredClone(game)
  match.roles=roles.slice()
  match.entities=match.entities.filter(e=>e.owner<0||isPlayerRole(match.roles[e.owner]))
  return match
}

// Keep the catalogue quote unchanged for unit upgrades and save validation.
export function queuePrice(game,owner,job){
  const kind=job.kind
  return job.paid??(kind==='transport'?{wood:ferryStats(game,owner).wood}:kind==='advance'?
    advancement(game.players[owner],game.settings)?.price:techById.get(kind)?.price??costs[kind])
}

function pay(player,kind,price=costs[kind],receipt) {
  const shift=metalShift(player,price)
  price=shiftPrice(price,shift)
  const ptr=kernel.try_pay(...resources.map(key=>player[key]),...resources.map(key=>price[key]??0))
  if(!ptr)return false
  if(shift&&receipt)receipt.metalShift=shift
  const balance=new Float64Array(kernel.memory.buffer,ptr,resources.length)
  for(const [i,key] of resources.entries())player[key]=balance[i]
  return true
}

// Fixed teams are assigned before the first tick. Legacy matches and
// free-for-all rooms have no team array and each seat fights independently.
function side(game,owner){
  if(!Number.isInteger(owner)||owner<0||game.roles&&!isPlayerRole(game.roles[owner]))return -1
  return game.teams?.[owner]??owner
}

export function hostile(game,a,b){
  if(game.diplomacy===1)return side(game,a)>=0&&side(game,b)>=0&&!!kernel.diplomacy_hostile(game.players.length,game.stances[a],a,b)
  return kernel.hostile_sides(side(game,a),side(game,b))!==0
}

export function contenders(game){
  const alive=new Set()
  for(const e of game.entities){
    if(!(e.hp>0)||alive.has(e.owner)||side(game,e.owner)<0||game.players[e.owner].resigned)continue
    const object=structureID(game.settings?.profile??'EE',e.type)??0
    if(e.passengers?.length||kernel.sustains_side(object,!!game.movement&&!!e.planned))alive.add(e.owner)
  }
  return alive
}

function activeMask(alive){
  let active=0
  for(const owner of alive)active|=1<<owner
  return active
}

export function command(game,owner,cmd,chainStart) {
  if (game.winner !== null) return 'finished'
  if (!Number.isInteger(owner) || !game.players[owner] || !cmd) return 'invalid'
  if (game.players[owner].resigned || (game.roles&&!isPlayerRole(game.roles[owner]))) return 'finished'
  if(cmd.type==='diplomacy'){
    if(game.diplomacy!==1||cmd.version!==1||!Number.isInteger(cmd.mask)||cmd.mask<0||cmd.mask>255||
      !Array.isArray(cmd.gifts)||Object.keys(cmd).some(k=>!['type','version','mask','gifts'].includes(k)))return 'diplomacy'
    const active=activeMask(contenders(game))
    const next=kernel.diplomacy_set(game.players.length,active,owner,game.stances[owner],cmd.mask,!!game.settings.lockTeams)
    if(next<0||next===game.stances[owner])return 'diplomacy'
    if(cmd.gifts.length){
      const error=transferTribute(cmd.gifts,game.players,owner,active)
      if(error)return error
    }
    game.stances[owner]=next
    return null
  }
  if(cmd.type==='tribute'){
    const alive=contenders(game)
    if(!alive.has(owner))return 'finished'
    return transferTribute(cmd.gifts,game.players,owner,activeMask(alive))
  }
  if (cmd.type==='resign') {
    // A resignation acts only on the authenticated seat. Never let a second
    // command in the same tick eliminate the last remaining side too.
    const alive=contenders(game)
    if(!alive.has(owner)||![...alive].some(other=>!mutual(game,owner,other)))return 'finished'
    game.players[owner].resigned=true
    return null
  }
  if (!Array.isArray(cmd.ids) || !cmd.ids.length || cmd.ids.length>200) return 'invalid'
  const ids = new Set(cmd.ids)
  const units = game.entities.filter(e => ids.has(e.id))
  if (units.length !== ids.size || units.some(e => e.owner!==owner)) return 'ownership'
  const { type, kind, x, z } = cmd
  if((type==='guard'||type==='patrol')&&!(game.movement>=7))return 'invalid'
  const p = game.players[owner]
  const candidate = game.entities.find(e=>e.id===cmd.target)
  const target=concealed(game,owner,candidate)?undefined:candidate
  if(type==='openGate'){
    if(![3,4].includes(game.forts)||cmd.ids.length!==1||cmd.target!==undefined||kind!=='gate')return 'invalid'
    return openGate(game,units[0])
  }
  if(type==='wallLine')return planWall(game,owner,cmd,command)
  if(type==='conscript'){
    if(game.scenario!==4||cmd.ids.length!==1||!canConscript(game,units[0],target))return 'conscriptTarget'
    if(p.gold<kernel.conscription_gold())return 'resources'
    units[0].order={type,target:target.id,left:kernel.conscription_ticks()}
    return null
  }
  if(type==='heal'){
    if(cmd.ids.length!==1||!healingState(game,units[0],target))return 'healTarget'
    units[0].order={type,target:target.id}
    return null
  }
  if(type==='cry')return battleCry(game,units,target,hostile)
  if(type==='convert'||type==='invoke'||type==='steer')return cast(game,units,cmd,target,hostile)
  if(type==='attribute'){
    const selected=units[0]
    if(!game.attributes||!game.settings||units.length!==1||selected.type!=='soldier'||!selected.hp)return 'invalid'
    const unit=catalogue(game.settings.profile).byId.get(selected.unit)
    if(!unit||!kernel.attribute_allowed(game.attributes,unit.object))return 'invalid'
    const offer=quote(game.settings.profile,p,unit,kind)
    if(!offer)return 'invalid'
    if(!pay(p,kind,offer.price))return 'resources'
    p.improvements??={}
    const entry=p.improvements[offer.root]??={levels:0}
    Object.assign(entry,{unit:unit.id,kind,left:kernel.attribute_ticks()})
    return null
  }
  if(type==='land')return orderLanding(game,units,cmd)
  if(type==='disembark')return disembark(game,units,cmd)
  if(type==='attack'&&kind==='flaming'&&(!units.every(e=>flamingBow(p,e))||fireClass(target)!==1))return 'target'
  if(type==='attack'&&units.some(e=>e.warRaft))return navalOrder(game,units,target,hostile)
  if(units.some(e=>e.transport||e.warRaft)&&!['move','stop'].includes(type))return 'unit'
  if(units.some(e=>e.type==='boat'))return marineCommand(units,cmd,target,game.settings)
  if(type==='demolish'){
    const [site]=units
    if(cmd.ids.length!==1||kind!==site.type||!kernel.can_demolish(game.faith??0,
      structureID(game.settings?.profile,site.type),!!site.hp&&!site.buildLeft&&!site.planned,
      site.queue?.length===0))return 'site'
    removeSite(game,site)
    return null
  }
  if(type==='abandon'){
    const [site]=units
    if(units.length!==1||!site.buildLeft||!(buildings[site.type]||site.type==='town'))return 'site'
    removeSite(game,site)
    return null
  }
  if(type==='rally'){
    const [site]=units
    if(units.length!==1||!['town','capital','barracks','archery','stable','siege'].includes(site.type)||site.buildLeft)return 'site'
    if(kind==='clear'){delete site.rally;return null}
    if(cmd.target!==undefined){
      if(!isTown(site.type)||target?.type==='deer'||!target?.hp||!Object.hasOwn(yields,target.type))return 'target'
      if(target.type==='farm'&&(target.owner!==owner||target.buildLeft))return 'target'
      site.rally={type:'gather',target:target.id,x:target.x,z:target.z}
    }else{
      if(!onMap(cmd,game.settings))return 'position'
      site.rally={type:'move',x,z}
    }
    return null
  }
  if(type==='trainFive'){
    if(!validQueueEdit(cmd))return 'invalid'
    const limit=kernel.production_batch(units[0].queue?.length??0)
    if(!limit)return 'queue'
    const single={type:'train',ids:cmd.ids,kind}
    for(let i=0;i<limit;i++){
      const error=command(game,owner,single)
      if(error)return i?null:error
    }
    return null
  }
  if(type==='cancel'||type==='dequeue'){
    const [site]=units
    if(type==='dequeue'&&!validQueueEdit(cmd))return 'invalid'
    const index=type==='cancel'?0:cmd.index
    const job=site.queue?.[index]
    if(units.length!==1||!job||job.kind!==kind)return 'site'
    if(type==='dequeue'&&kernel.cancel_slot(site.queue.length,cmd.length,index,
      (job.unit??null)===cmd.unit)<0)return 'site'
    const price=shiftPrice(queuePrice(game,owner,job),job.metalShift)
    if(!price)return 'invalid'
    // Scenario policy until the exact refund is measured in a running match.
    for(const [key,value] of Object.entries(price))p[key]+=value
    site.queue.splice(index,1)
    return null
  }
  if(type==='upgrade'&&(kind==='boat'||kind==='transport'&&hasRefits(game.transport)||kind==='warRaft'&&game.navy===2)){
    const [dock]=units
    if(!game.fishing||units.length!==1||dock.type!=='dock'||dock.buildLeft)return 'site'
    const ferry=kind==='transport',armed=kind==='warRaft'
    const next=armed?frigateUpgrade(game,owner):ferry?ferryUpgrade(game,owner):null
    const action=armed?'frigateRefit':ferry?'ferryRefit':'refit'
    const cost=armed?next?.price.wood:ferry?next?.wood:kernel.boat_upgrade_cost(p.epoch,game.settings.profile==='AoC',p.boatLevel??0)
    if(!cost)return 'epoch'
    const queued=game.entities.some(e=>e.owner===owner&&e.queue?.some(job=>job.kind===action))
    const order=productionOrder(dock.queue.length,queued)
    if(order.reason)return order.reason
    const paid=armed?{...next.price}:ferry?{wood:cost}:{wood:cost,food:cost},ticks=next?.ticks??kernel.boat_upgrade_ticks()
    const entry={kind:action,paid,left:ticks,total:ticks}
    if(!pay(p,kind,paid,entry))return 'resources'
    dock.queue.push(entry)
    return null
  }
  if(units[0]?.type==='stable'&&!game.stable)return 'site'
  if(type==='upgrade'){
    const [site]=units
    const hero=isHero(kind)
    if(!p.upgrades||units.length!==1||site.buildLeft||
      (hero?!isTown(site.type):!['barracks','archery','stable','siege'].includes(site.type)))return 'site'
    if(kernel.queue_slot(site.queue.length,false)<0)return 'queue'
    const unit=hero?nextWarrior(game,owner,isStrategist(kind)?strategists:warriors):productionOptions(game.settings,p,site.type,site.type==='stable'?game.stable:game.siege??0).upgrade.find(u=>u.id===kind)
    if(!unit||unit.id!==kind)return 'epoch'
    if(game.entities.some(e=>e.owner===owner&&e.queue?.some(q=>q.kind==='upgrade'&&q.unit===kind)))return 'queued'
    const {price,ticks}=unit.upgrade
    const entry={kind:'upgrade',unit:kind,paid:price,left:ticks,total:ticks}
    if(!pay(p,kind,price,entry))return 'resources'
    site.queue.push(entry)
    return null
  }
  if (['research','advance','train'].includes(type)) {
    const site = units[0]
    let troop
    if(type==='train'&&isHero(kind)){
      if(!game.heroes)return 'invalid'
      const line=isStrategist(kind)?strategists:warriors
      troop=line[warriorRank(game,owner,line)-3]
      if(troop?.id!==kind||game.heroes===1&&p.epoch!==3)return 'epoch'
      if(!canTrainWarrior(game,owner))return 'queued'
    }else if(type==='train'&&specialist(kind)){
      if(!game.faith)return 'invalid'
    }else if(type==='train'&&kind==='warRaft'){
      if(!game.navy)return 'invalid'
      if(!hasWater(game.settings)||p.epoch<warRaft.epoch)return 'epoch'
    }else if(type==='train'&&(kind==='boat'||kind==='transport')){
      if(kind==='transport'&&!game.transport)return 'invalid'
      if(!game.fishing||!hasWater(game.settings)||!kernel.fishing_boat(p.epoch,game.settings.profile==='AoC',0))return 'epoch'
    }else if(type==='train'&&kind!=='villager'&&p.upgrades){
      const profile=game.settings.profile
      troop=kind==='soldier'?defaultTroop(profile,p):productionOptions(game.settings,p,site.type,site.type==='stable'?game.stable:game.siege??0).train.find(u=>u.id===kind)
      if(!troop)return 'invalid'
    }
    const job = troop?'soldier':type==='train' ? kind : type==='research' ? kind??'research' : type
    const tech=type==='research'?techById.get(job):null
    if(type==='research'&&(!tech||!enabled(game,tech)||(!p.tech&&job!=='research')))return 'invalid'
    if (type==='train' && !specialist(job) && !['villager','soldier','boat','transport','warRaft'].includes(job)) return 'invalid'
    const militarySite=troop?.hero?'town':cavalryById.has(troop?.id)?'stable':troop&&catalogue(game.settings.profile).siege.includes(troop)?'siege':troop && catalogue(game.settings.profile).range.includes(troop)?'archery':'barracks'
    const requiredSite=tech?.site??(specialist(job)?'temple':job==='boat'||job==='transport'||job==='warRaft'?'dock':job==='soldier'?militarySite:'town')
    if (units.length!==1 || (site.type==='capital'?'town':site.type)!==requiredSite || site.buildLeft) return 'site'
    const next=job==='advance'?advancement(p,game.settings):null
    let slot
    if(job==='advance'){
      const queued=game.entities.some(e=>e.owner===owner&&e.queue?.some(q=>q.kind==='advance'))
      const built=game.entities.filter(e=>e.owner===owner&&e.type==='barracks'&&!e.buildLeft).length
      const order=ageOrder(site.queue.length,queued,built,next,!!game.settings)
      if(order.reason)return order.reason
      slot=order.slot
    }else{
      const recruiting=type==='train'
      const queued=!recruiting&&site.queue.some(item=>item.kind===job)
      const order=productionOrder(site.queue.length,queued,recruiting?populationCost(troop?.id):0,
        recruiting?population(game,owner).free:0)
      if(order.reason)return order.reason
      slot=order.slot
    }
    if(tech&&p.tech){
      if(!available(p,tech))return 'epoch'
      if(game.entities.some(e=>e.owner===owner&&e.queue?.some(q=>q.kind===job)))return 'queued'
    }
    if (job==='research' && p.researched) return 'researched'
    const ferry=job==='transport'?ferryStats(game,owner):null
    const civilian=job==='warRaft'?frigateStatsFor(p,p.frigateLevel??0):ferry?{price:{wood:ferry.wood},ticks:ferry.ticks}:p.civilization&&(job==='boat'||job==='villager')?civilianTraining(p,job):null
    const clergy=specialist(job)&&p.civilization?.version>=11?templeTraining(p,job):null
    const training=clergy??(troop&&!troop.hero?troopTraining(p,troop):troop)
    const ticks=civilian?.ticks??training?.ticks??next?.ticks??tech?.ticks??duration[job]
    const entry={kind:job,left:ticks,total:ticks}
    if(!pay(p,job,civilian?.price??training?.price??next?.price??tech?.price,entry))return 'resources'
    if(civilian&&(!ferry||hasRefits(game.transport)))entry.paid=civilian.price
    if(clergy)entry.paid=clergy.price
    if(troop)Object.assign(entry,{unit:troop.id,paid:training.price})
    site.queue.splice(slot,0,entry)
    return null
  }
  if (!units.every(mobile)) return 'unit'
  if(type==='board'&&units.some(e=>specialist(e.type)))return 'unit'
  if(type==='board')return board(game,units,target)
  if(type==='behaviour')return setBehaviour(game,units,kind)
  if(type==='guard'){
    for(const e of units){
      delete e.facing
      e.order={type:'move',x:e.x,z:e.z,guard:true,engage:true}
    }
    return null
  }
  if(type==='formation'){
    if(!formations.includes(kind))return 'invalid'
    for(const unit of units)unit.formation=kind
    return null
  }
  if(type==='stop'){
    for(const unit of units)if(unit.order?.type!=='attack')unit.order=null
    return null
  }
  let order
  if(type==='repair'){
    if(!units.every(e=>e.type==='villager'))return 'villager'
    if(!target?.hp||target.owner!==owner||!target.queue||target.buildLeft||target.hp>=target.maxHp)return 'site'
    order={type,target:target.id}
  }else if(type==='populate'){
    if(!units.every(e=>e.type==='villager'))return 'villager'
    if(!target||target.owner!==owner||!civic[target.type]||target.buildLeft)return 'site'
    if(staffCount(target)>=civic[target.type].max)return 'staffFull'
    order={type,target:target.id}
  }else if (type==='move'||type==='patrol') {
    if (!onMap(cmd,game.settings)) return 'position'
    if(cmd.heading!==undefined&&(!Number.isFinite(cmd.heading)||Math.abs(cmd.heading)>Math.PI))return 'invalid'
    if(cmd.append===true&&units.some(e=>e.order?.type==='move'&&e.order.waypoints?.length>=32))return 'queue'
    order = {type:'move',x,z}
    if(cmd.engage===true||type==='patrol')order.engage=true
  } else if (type==='attack') {
    if (!target || target.planned) return 'target'
    if(target.type==='deer'?!units.every(e=>e.type==='soldier'):!hostile(game,owner,target.owner))return 'target'
    if(!units.some(e=>hit(game,e,target)>0))return 'targetClass'
    order = {type,target:target.id}
    if(kind==='flaming')order.flaming=1
  } else if (type==='build' || type==='gather') {
    if (!units.every(e=>e.type==='villager')) return 'villager'
    if (type==='gather') {
      if (!target) return 'target'
      if(target.type==='farm'){
        if(target.owner!==owner||target.buildLeft||units.length!==1||
          !game.entities.some(e=>e.id===target.granary&&e.hp>0))return 'target'
        if(game.entities.some(e=>e.order?.type==='gather'&&e.order.target===target.id&&!ids.has(e.id)))return 'occupied'
      }else if(target.owner!==-1||!Object.hasOwn(yields,target.type))return 'target'
      if(game.settings&&!mineOpen(game,target,ids,owner))return game.harvest>=2?'gatherFull':'miners'
      order = {type,target:target.id}
    } else if (cmd.target!==undefined) {
      if(!target?.buildLeft||target.owner!==owner)return 'site'
      order = {type,target:target.id}
    } else {
      const structure=kind??'barracks'
      if(typeof structure!=='string'||!Object.hasOwn(buildings,structure))return 'invalid'
      if(isFort(structure)&&(!fortSupported(game.forts)||!fortAvailable(structure,p.epoch,game.forts)))return 'epoch'
      if(isWonder(structure)&&(!game.wonders||!kernel.wonder_unlocked(game.settings.startEpoch,p.epoch)))return 'epoch'
      if(structure==='temple'&&!game.faith)return 'invalid'
      if(structure==='hospital'&&game.medicine!==1)return 'invalid'
      if(structure==='dock'&&(!game.fishing||p.epoch<2))return 'epoch'
      if(structure==='stable'&&!kernel.stable_available(game.stable??0,p.epoch))return 'epoch'
      if(structure==='siege'&&!kernel.siege_available(game.siege,p.epoch))return 'epoch'
      if(structure==='archery'?!canBuildRange(p):['farm','granary','university','hospital'].includes(structure) && (p.epoch<3||!game.settings))return 'epoch'
      const r=radius({type:structure,owner})
      const {error,granary}=checkSite(game.entities,owner,structure,cmd,game.settings,chainStart)
      if(error)return error
      if(structure==='dock'||isGenerated(game.settings)){
        // Verify a clear land approach before relocating units or taking wood.
        const nav=navigation(game,owner)
        const bank=isGenerated(game.settings)?{x,z}:{x,z:z+Math.sign(z)*(r+.7)}
        if(!clear(nav,bank,bank)||!units.every(u=>clear(nav,u,bank)||route(nav,u,bank)))return 'occupied'
      }
      // Reserve all relocation spots before charging. A new foundation must
      // never displace opponents or strand its own builders inside the wall.
      const moves = new Map()
      for (const e of game.entities) {
        if (structure==='farm'||!mobile(e) || distance(e,cmd)>=r+radius(e)) continue
        if (e.owner!==owner) return 'occupied'
        const spot = freeExit(game,{x,z,type:structure,owner},moves,e)
        if (!spot) return 'occupied'
        moves.set(e,spot)
      }
      const receipt={}
      if (!pay(p,structure,buildPrice(structure,p,game.forts),receipt)) return 'resources'
      for (const [e,spot] of moves) Object.assign(e,spot)
      // The order and its payment stay identical for both civic stages.
      const stage=structure==='settlement'?foundation(game,owner):structure
      const site = spawn(game,stage,owner,x,z)
      Object.assign(site,receipt)
      if(p.insurance===1)site.insured=structure
      // Before staffed towns (3a881d0) granaries had no staff field.
      // Even an extra zero changes historical checkpoint hashes.
      if(civic[structure]&&(structure!=='granary'||game.construction||
          game.entities.some(e=>e.staff!==undefined)))site.staff=civic[stage].min
      if(granary)site.granary=granary.id
      site.buildLeft = site.buildTotal = buildTicks(structure,p,game.forts)
      site.hp = 1
      if(game.construction)site.planned=true
      order = {type,target:site.id}
    }
  } else return 'invalid'
  // Stable entity order makes the formation independent of selection order.
  const marching=type==='move'||type==='patrol'
  const queue=marching&&cmd.append===true
  const arranged=marching&&(cmd.heading!==undefined||units.some(e=>e.formation))
  const positions=arranged&&marchSlots(units,x,z,cmd.heading,queue,game.settings)
  const slots=marching&&units.length>1&&!arranged&&formation(units.length,x,z,game.movement,game.settings)
  for (const [i,e] of units.entries()) {
    if(type==='attack'&&!hit(game,e,target))continue
    if(type==='build'&&game.construction){
      schedule(e,order.target,cmd.append===true)
      continue
    }
    const prior=queue&&e.order?.type==='move'&&!e.order.guard?e.order:null
    if(!prior)delete e.facing
    e.order = {...order}
    if(slots||positions){
      const slot=positions?positions[i]:slots(i)
      if (onMap(slot,game.settings)) Object.assign(e.order,slot)
      const from=prior?.waypoints?.at(-1)??prior??e
      if(units.length>1&&game.movement&&hasRiver(game.settings)&&Math.abs(from.z)>4&&Math.abs(e.order.z)>=7&&from.z*e.order.z<0)
        assignLane(e.order,i,game.movement,units.length)
    }
    if(type==='patrol'){
      const from=prior?.waypoints?.at(-1)??prior??e
      e.order.patrol={x:from.x,z:from.z,index:i,count:units.length}
    }
    if(prior){
      prior.waypoints??=[]
      prior.waypoints.push(e.order)
      e.order=prior
    }
  }
  if(game.movement>=2&&(slots||positions)&&units.some(e=>e.order?.lane))shareBridge(game.entities,game.movement)
  return null
}

// Production and relocation use the same clearance as walking. Wait when
// the exits are blocked rather than spawning on top of a unit or in water.
function freeExit(game,site,moves,worker) {
  const offset=worker ? Math.atan2(worker.z-site.z,worker.x-site.x) : 0
  for (let i=0;i<24;i++) {
    const angle=offset+Math.ceil(i/2)*(i%2 ? 1 : -1)*Math.PI/12
    const r=radius(site)+0.6
    const spot={x:site.x+r*Math.cos(angle),z:site.z+r*Math.sin(angle)}
    if (onMap(spot,game.settings) && game.entities.every(e=>e===worker || !e.hp || e.planned&&e.owner!==site.owner ||
        distance(spot,moves?.get(e)??e)>=radius(e)+0.36)) return spot
  }
  return null
}

// A visibility graph around circular building footprints and the two banks.
// Each edge is checked over its entire length, including entry and exit from
// the ford. Navigation data are derived from geometry and never saved.
const navCache=new WeakMap()
function navigation(game,owner) {
  const buildings=game.entities.filter(e=>e.owner>=0 && e.hp && (!e.planned||e.owner===owner) && !mobile(e) && e.type!=='boat' && e.type!=='farm' &&
    !(e.type==='gate'&&game.forts&&kernel.gate_passable(game.forts,e.buildLeft,mutual(game,owner,e.owner))))
  if(!navCache.has(game))navCache.set(game,new Map())
  const cache=navCache.get(game)
  const cached=cache.get(owner)
  if (cached && buildings.length===cached.buildings.length &&
      buildings.every((e,i)=>e===cached.buildings[i])) return cached
  const nav=graph(buildings,game.settings)
  nav.player=game.players[owner]
  nav.medicine=game.medicine
  nav.siege=game.siege
  cache.set(owner,nav)
  return nav
}

function graph(buildings,settings){
  const nodes=[]
  const river=hasRiver(settings)
  if(river)for (const x of [-4.9,0,4.9]) for (const z of [-4,4]) nodes.push({x,z})
  for (const b of buildings) {
    // The chord between adjacent points must clear the inflated radius.
    const r=(radius(b)+0.36)/Math.cos(Math.PI/12)
    for (let i=0;i<12;i++) {
      const angle=Math.PI*i/6
      const node={x:b.x+r*Math.cos(angle),z:b.z+r*Math.sin(angle)}
      if (onMap(node,settings)) nodes.push(node)
    }
  }
  return {buildings,nodes,river,settings,edges:new Map()}
}

function clear(nav,a,b) {
  if(isGenerated(nav.settings)&&!landSegment(nav.settings,a,b))return false
  const dx=b.x-a.x, dz=b.z-a.z
  if (nav.river && Math.min(a.z,b.z)<4 && Math.max(a.z,b.z)>-4 && dz) {
    for (const bank of [-4,4]) {
      const t=(bank-a.z)/dz
      if (t>=0 && t<=1 && Math.abs(a.x+t*dx)>=5) return false
    }
  }
  const len=dx*dx+dz*dz
  for (const site of nav.buildings) {
    if (site===b||site===b.dock) continue
    const x=site.x-a.x,z=site.z-a.z
    const t=len ? Math.max(0,Math.min(1,(x*dx+z*dz)/len)) : 0
    if ((x-t*dx)**2+(z-t*dz)**2 < (radius(site)+0.35)**2) return false
  }
  return true
}

// A* with lazy adjacency. Open nodes are iterated in insertion order, giving
// stable tie breaks even when rebuilding the cache after a save/load.
function route(nav,start,end,permit) {
  if(isGenerated(nav.settings)){
    const blocks=nav.buildings.filter(b=>b!==end&&b!==end.dock).map(b=>[b.x,b.z,radius(b)])
    return terrainPath(nav.settings,start,end,false,blocks,permit?.followers,permit?.completed)
  }
  const open=new Set([start]), cost=new Map([[start,0]]), previous=new Map()
  while (open.size) {
    let next, best=Infinity
    for (const node of open) {
      const estimate=cost.get(node)+distance(node,end)
      if (estimate<best) { next=node; best=estimate }
    }
    open.delete(next)
    if (clear(nav,next,end)) {
      const path=[]
      for (let n=next;n!==start;n=previous.get(n)) path.push({x:n.x,z:n.z})
      return path
    }
    let edges=nav.edges.get(next)
    if (!edges) {
      edges=nav.nodes.filter(n=>n!==next && clear(nav,next,n))
      if (next!==start) nav.edges.set(next,edges)
    }
    for (const node of edges) {
      const g=cost.get(next)+distance(next,node)
      if (g>=(cost.get(node)??Infinity)) continue
      previous.set(node,next)
      cost.set(node,g)
      open.add(node)
    }
  }
  return null
}

// An idle unit blocks a waypoint. Hand the entire local graph to earth-sim
// and copy just the chosen nodes into the saved order.
function detour(nav,start,end){
  if(isGenerated(nav.settings))return route(nav,start,end)
  const count=1+nav.nodes.length
  const ptr=kernel.detour_buffer(count,nav.buildings.length)
  const data=new Float64Array(kernel.memory.buffer,ptr,2*count+3*nav.buildings.length)
  let i=0
  for(const p of [start,...nav.nodes]){
    data[i++]=p.x
    data[i++]=p.z
  }
  for(const b of nav.buildings){
    data[i++]=b.x
    data[i++]=b.z
    data[i++]=radius(b)
  }
  const length=kernel.detour_path(count,end.x,end.z,nav.river)
  if(length<0)return null
  // The search can grow WASM memory, invalidating the input view.
  const path=new Float64Array(kernel.memory.buffer,ptr,length)
  return Array.from(path,index=>({...nav.nodes[index]}))
}

function approach(nav,unit,target,reach,permits) {
  const order=unit.order
  if (target===order) {
    // A formation slot can fall inside a building. Stop at its perimeter.
    const occupied=nav.buildings.find(b=>distance(b,target)<radius(b)+0.35)
    if (occupied) { target=occupied; reach=radius(occupied)+0.4 }
  }
  // Aim for the dry edge when a dock origin lies just inside the river.
  // Keep the actual foundation position and the existing collision radius.
  if(nav.river&&target.type==='dock'&&Math.abs(target.z)<4)
    target={x:target.x,z:Math.sign(target.z)*4,dock:target}
  const d=distance(unit,target)
  if (d<=reach+1e-8) {
    delete order.path
    return true
  }
  let dest=target
  if (clear(nav,unit,target)) {delete order.path;delete order.routeSlices}
  else {
    let waypoint=order.path?.at(-1)
    if (!waypoint || !clear(nav,unit,waypoint)) {
      if(permits&&!permits.has(unit))return null
      const path=route(nav,unit,target,target===order?permits?.get(unit):undefined)
      if(path===undefined){
        order.routeSlices=(order.routeSlices??0)+1
        return null
      }
      delete order.routeSlices
      order.path=path
      waypoint=order.path?.at(-1)
      if (!waypoint) {unit.order=null;return false}
    }
    dest=waypoint
  }
  const len=distance(unit,dest)
  let speed=specialist(unit.type)?faithSpeed(nav.player,unit.type):unit.type==='soldier'?0.45:nav.medicine?citizenSpeed(nav.player):0.36
  // Earlier replays first applied the machine speed after any attribute purchase.
  const archerTempo=nav.player?.civilization?.version>=4
  if(unit.unit&&(cavalryById.has(unit.unit)||archerTempo||nav.player.improvements||nav.siege>=4&&siegeById.has(unit.unit))){
    const type=catalogue(nav.settings.profile).byId.get(unit.unit)
    speed=combatValue(nav.player,type,levels(nav.settings.profile,nav.player,type),2,type?.speed??speed)
  }
  const remaining=dest===target ? len-reach : len
  if (dest!==target && remaining<=speed) {
    unit.x=dest.x
    unit.z=dest.z
    order.path.pop()
  } else {
    const k=Math.min(speed,remaining)/len
    unit.x+=(dest.x-unit.x)*k
    unit.z+=(dest.z-unit.z)*k
  }
  return false
}

function hit(game,attacker,target,zones=[]){
  if(specialist(attacker.type)||isTower(attacker))return 0
  if(!game.players[attacker.owner].upgrades)return attacker.type==='soldier'?15:5
  const profile=game.settings.profile
  const {byId}=catalogue(profile)
  const object=e=>e.warRaft?frigates[e.frigateLevel??0].object:e.unit?byId.get(e.unit)?.object:structureID(profile,e.type)
  const points=damage(profile,object(attacker),object(target),{
    attack:game.medicine&&attacker.type==='villager'?
      modified(game.players[attacker.owner],'attack',kernel.medical_attack(medicalRank(game.players[attacker.owner],'citizenCombat'))):undefined,
    attackMask:game.players[attacker.owner].civilization?.mask,
    attackLevels:attacker.due?attacker.levels??0:levels(profile,game.players[attacker.owner],byId.get(attacker.unit)),
    defenseMask:game.players[target.owner]?.civilization?.mask,
    defenseLevels:levels(profile,game.players[target.owner],byId.get(target.unit)),
    morale:target.shaken?0:Math.max(target.morale??0,moraleFor(zones,target)),
    computerDifficulty:game.roles?.[attacker.owner]==='computer'?game.settings.difficulty:undefined
  })
  return downhillDamage(game,attacker,target,points)
}

function retaliate(game,target,source){
  if(!source?.hp||concealed(game,target.owner,source)||!target.hp||target.type!=='soldier'||target.order)return
  if(target.behaviour){
    if(target.behaviour==='scout'&&hostile(game,target.owner,source.owner)){
      const nav=navigation(game,target.owner)
      retreat(game,target,source,point=>onMap(point,game.settings)&&clear(nav,target,point))
    }
    return
  }
  if(hit(game,target,source))
    target.order={type:'attack',target:source.id}
}

// Ground impacts resolve in launch order before units move or repair.
// The firing unit can die or upgrade without changing a shell in flight.
function impacts(game,byId,zones){
  const pending=[]
  let indexed=false
  for(const shot of game.projectiles){
    const phase=kernel.shell_phase(game.tick,shot.due,!!game.players[shot.owner].resigned)
    if(phase===0)continue
    if(phase===1){pending.push(shot);continue}
    // No unit moves between impacts. Health can change after each hit.
    if(!indexed){
      const size=game.entities.length,ptr=kernel.blast_buffer(size)
      const rows=new Float64Array(kernel.memory.buffer,ptr,size*3)
      let i=0
      for(const e of game.entities){
        rows[i++]=e.x
        rows[i++]=e.z
        rows[i++]=e.hp&&!e.planned&&e.owner>=0?radius(e):-1
      }
      indexed=true
    }
    const base=catalogue(game.settings.profile).byId.get(shot.unit).object
    const object=shot.flaming?kernel.flaming_object(1,6,base):base
    const ptr=kernel.blast_query(shot.x,shot.z)
    const result=new Uint32Array(kernel.memory.buffer,ptr,game.entities.length+1)
    // Retaliation may grow WASM memory while iterating a volley.
    for(const index of result.slice(1,1+result[0])){
      const target=game.entities[index]
      if(!target.hp)continue
      const divisor=kernel.blast_divisor(object,hostile(game,shot.owner,target.owner),
        target.id===shot.target,distance(shot,target),radius(target))
      if(!divisor)continue
      const points=hit(game,shot,target,zones)
      if(!points)continue
      target.hp=kernel.after_blast(target.hp,points,divisor)
      if(shot.flaming&&!target.burning&&fireClass(target)===1&&
        kernel.flaming_ignites(game.settings.seed,shot.tick,shot.id,target.id))target.burning=kernel.fire_clock()
      retaliate(game,target,byId.get(shot.id))
    }
  }
  if(pending.length)game.projectiles=pending
  else delete game.projectiles
}

// Keep the pending hits local to this step. Taking a direct hit must
// not cancel a ready fighter's action just because its ID comes later.
function deferHit(contacts,target,source,points){
  if(!contacts.volley||!(target.type==='soldier'||target.type==='villager'&&target.order?.type==='attack'))return false
  let entry=contacts.volley.get(target)
  if(!entry)contacts.volley.set(target,entry={damage:0,sources:[]})
  entry.damage+=points
  entry.sources.push(source)
  return true
}

function resolveVolley(game,volley){
  let fallen=0
  if(!volley?.size)return fallen
  for(const [target,{damage}] of volley){
    if(!target.hp)continue
    target.hp=kernel.volley_hp(target.hp,damage)
    if(!target.hp)fallen|=1<<target.owner
  }
  for(const [target,{sources}] of volley){
    if(!target.hp||target.order)continue
    const source=sources.find(e=>e.hp&&hostile(game,target.owner,e.owner))
    if(source)retaliate(game,target,source)
  }
  return fallen
}

function strike(game,e,target,weapon,zones,contacts){
  if(e.cooldown)return
  const points=hit(game,e,target,zones)
  const flame=e.order?.flaming&&flamingBow(game.players[e.owner],e)
  const ptr=kernel.land_strike(flame||weapon?.object||0,weapon?.range??0,weapon?.interval??0,
    weapon?distance(e,target):0,!!game.ballistics&&target.owner>=0,target.hp,points,
    !!points||!!hit(game,e,target))
  if(!ptr){e.order=null;return}
  const [cooldown,ranged,flight,remaining]=new Float64Array(kernel.memory.buffer,ptr,4)
  e.cooldown=cooldown
  if(ranged||weapon?.gear==='ram'){
    e.shot={tick:game.tick,target:target.id}
    if(flight){
      const {id,owner,unit}=e
      const aim={sx:e.x,sz:e.z,x:target.x,z:target.z}
      if(flame)aim.flaming=1
      Object.assign(e.shot,aim,{flight})
      game.projectiles??=[]
      const packed=levels(game.settings.profile,game.players[owner],weapon)
      game.projectiles.push({id,owner,unit,...(packed?{levels:packed}:{}),...aim,target:target.id,tick:game.tick,due:game.tick+flight})
      return
    }
  }
  if(weapon?.object===13&&game.stable===3){
    // Use the same live spatial index as attack-move. Copy the candidates
    // before callbacks can grow WASM memory or issue a new contact search.
    contacts.sync(game)
    const ptr=kernel.march_trample(game.stable,e.x,e.z,e.owner,target.id)
    const rows=new Uint32Array(kernel.memory.buffer,ptr)
    const nearby=rows.slice(0,rows.indexOf(0xffffffff))
    for(const i of nearby){
      const other=game.entities[i]
      if(!other.hp||other.planned||other.owner<0&&other.type!=='deer')continue
      const amount=hit(game,e,other,zones)
      if(!amount)continue
      if(deferHit(contacts,other,e,amount))continue
      other.hp=Math.max(0,other.hp-amount)
      if(other.type==='deer')hunted(game,other,e)
      else if(hostile(game,other.owner,e.owner))retaliate(game,other,e)
    }
  }
  if(deferHit(contacts,target,e,points))return
  target.hp=remaining
  if(target.type==='deer'&&points)hunted(game,target,e)
  retaliate(game,target,e)
}

function hunted(game,target,e){
  if(e.type==='soldier')target.military=true
  if(!target.hp){
    const hp=kernel.deer_meat(!!target.military)
    Object.assign(target,{type:'carcass',hp,maxHp:hp,born:game.tick})
    delete target.home
    delete target.military
  }
}

function landWeapon(game,e){
  if(e.type==='villager'&&game.ballistics===2)return {object:32,range:citizenRange(game.players[e.owner]),interval:kernel.citizen_interval()}
  return e.unit?catalogue(game.settings.profile).byId.get(e.unit):null
}

export function effectiveRange(game,e,weapon){
  if(e.type==='villager'&&game.ballistics===2)return citizenRange(game.players[e.owner])
  return kernel.weapon_range(weapon?combatValue(game.players[e.owner],weapon,levels(game.settings.profile,game.players[e.owner],weapon),3,weapon.range):0)
}

// Explicit attack-move and patrol retain the movement 7 rules.
// Ties keep entity order. Never acquire a hidden foundation or a contact
// beyond the unit's own vision, even with a long-range weapon.
function engage(game,e,zones,nav,grid,contacts){
  if(isTower(e))return false
  const weapon=landWeapon(game,e)
  const range=effectiveRange(game,e,weapon)
  const choice=chooseContact(game,e,range,hostile,other=>hit(game,e,other),contacts)
  const target=choice?.target
  if((e.order.guard||e.order.automatic)&&target?.id!==e.order.target)delete e.order.path
  if(!target){delete e.order.target;return false}
  e.order.target=target.id
  const reach=kernel.weapon_reach(range,radius(target))
  if(choice.intercept){
    const {x,z,order}=e
    approach(nav,e,target,reach)
    // An unreachable contact must not cancel the guard post.
    if(!e.order){delete order.target;e.order=order;return false}
    reserve(grid,e,x,z,(from,to)=>onMap(to,game.settings)&&clear(nav,from,to))
    return true
  }
  strike(game,e,target,weapon,zones,contacts)
  return true
}

// A shared route can leave a whole crew on the same waypoint. Workers
// already in reach can sidestep along the wall while contributing normally.
// Earlier workers keep priority. Never move farther than a walking tick.
function joinCrew(game,nav,teams,site,worker){
  if(!teams.has(site))teams.set(site,[])
  const crew=teams.get(site)
  if(game.construction>=2&&site.type!=='farm'&&crew.some(other=>distance(worker,other)<.76)){
    const angle=Math.atan2(worker.z-site.z,worker.x-site.x)
    const r=radius(site)+.67
    const arc=Math.PI/Math.floor(Math.PI*r/.82)
    for(let i=1;i<=2*Math.PI/arc;i++){
      const delta=Math.ceil(i/2)*arc*(i%2?1:-1)
      const goal={x:site.x+r*Math.cos(angle+delta),z:site.z+r*Math.sin(angle+delta)}
      if(!onMap(goal,game.settings)||!clear(nav,goal,goal)||crew.some(other=>distance(goal,other)<.76))continue
      const turn=Math.sign(delta)*Math.min(Math.abs(delta),.32/r)
      const nextRadius=Math.min(r,distance(worker,site)+.1)
      const next={x:site.x+nextRadius*Math.cos(angle+turn),z:site.z+nextRadius*Math.sin(angle+turn)}
      if(!onMap(next,game.settings)||distance(worker,next)>.36||!clear(nav,worker,next))continue
      Object.assign(worker,next)
      break
    }
  }
  crew.push(worker)
}

// Select only obstructed marches. The unmodified order is the queue entry,
// so cancelling, replacing, saving or resuming needs no extra stored state.
// Each seat offers its first waiting unit before any seat takes a second.
function routePermits(game){
  if(!game.marchRouting)return null
  const queues=game.players.map(()=>[])
  let mask=0,marches=0
  for(const unit of game.entities){
    const a=unit.order
    if(!unit.hp||a?.type!=='move'||!queues[unit.owner]||!mobile(unit))continue
    queues[unit.owner].push(unit)
    marches++
    mask|=1<<unit.owner
  }
  const permits=new Map(),claimed=new Set()
  const capacity=game.marchRouting>=2?kernel.march_group_size():1
  const seat=game.marchRouting===3?kernel.march_slice_seat:kernel.march_route_seat
  let previous=8
  while(mask){
    const owner=seat(game.tick,mask,permits.size,previous,game.marchRouting>=2?marches:0)
    if(owner===8)break
    const queue=queues[owner],nav=navigation(game,owner)
    let i=0
    for(;i<queue.length;i++){
      const e=queue[i],a=e.order
      if(claimed.has(e))continue
      const next=a.detour?.at(-1)??a.path?.at(-1)
      if(!(a.blocked>=3)&&(next&&clear(nav,e,next)||clear(nav,e,a)))continue
      const followers=[]
      if(game.marchRouting>=2&&!a.engage&&!a.path&&!a.detour&&!a.blocked){
        for(let j=i+1;j<queue.length&&followers.length+1<capacity;j++){
          const other=queue[j],goal=other.order
          if(!goal.engage&&!goal.path&&!goal.detour&&!goal.blocked&&
            !claimed.has(other)&&kernel.march_follower(distance(e,other),distance(a,goal))){
            followers.push(other)
            claimed.add(other)
          }
        }
      }
      permits.set(e,{followers,completed:game.marchRouting===3?a.routeSlices??0:undefined})
      previous=owner
      i++
      break
    }
    if(i===queue.length)mask&=~(1<<owner)
    else queues[owner]=queue.slice(i)
  }
  return permits
}

function work(game,e,byId,nav,repairs,sites,zones,grid,contacts,permits) {
  const a=e.order, p=game.players[e.owner]
  const target=byId.get(a.target)
  if(a.type==='heal'){
    const state=healingState(game,e,target)
    if(!state)e.order=null
    else if(state===1)approach(nav,e,target,kernel.strategist_radius()-.001)
    return
  }
  if (a.type==='move') {
    if(a.engage&&engage(game,e,zones,nav,grid,contacts))return
    if(a.automatic&&a.engage&&!a.guard){e.order=null;return}
    const {x,z}=e
    if(grid&&a.blocked>=3){
      if(permits&&!permits.has(e))return
      delete a.blocked
      delete a.lane
      delete a.wideLane
      delete a.laneExit
      delete a.extendedExit
      const obstacles=game.entities.filter(b=>mobile(b)&&!b.order&&b.hp&&distance(e,b)<4)
      if(obstacles.some(b=>distance(a,b)<.7&&distance(e,b)<1.16)){e.order=null;return}
      if(obstacles.length){
        const local=graph(nav.buildings.concat(obstacles),game.settings)
        const goal=a.path?.at(-1)??a
        // A worker can stand on the building's routing node. In that case
        // route around both to the actual destination, skipping the blocked node.
        const occupied=obstacles.some(b=>distance(goal,b)<.7)
        if(game.movement>=5&&goal!==a&&occupied){
          permits?.delete(e)
          a.detour=detour(local,e,a)
          if(a.detour)delete a.path
        }else if(!occupied&&!clear(local,e,goal)){
          permits?.delete(e)
          a.detour=route(local,e,goal)
        }
      }
    }
    let crossing
    if(a.lane){
      crossing=crossingPoint(e)
      if(!crossing||!clear(nav,crossing,crossing)){
        delete a.lane
        delete a.wideLane
        delete a.laneExit
        delete a.extendedExit
        crossing=null
      }
    }
    const via=a.detour?.at(-1)
    if(via&&!clear(nav,e,via))delete a.detour
    if(a.detour?.length){
      if(approach(nav,e,via,.01))a.detour.pop()
    }else if(crossing)approach(nav,e,crossing,.01)
    else {
      const arrived=approach(nav,e,a,0.01,permits)
      if(arrived===null)return
      if(arrived){
        const mode=kernel.march_arrival(!!a.waypoints?.length,!!a.guard,!!a.patrol)
        if(mode===1)return
        if(mode===2){
          const {x,z,index,count}=a.patrol
          e.order={type:'move',x,z,engage:true,patrol:{x:a.x,z:a.z,index,count}}
          if(count>1&&hasRiver(game.settings)&&Math.abs(e.z)>4&&Math.abs(z)>=7&&e.z*z<0)
            assignLane(e.order,index,game.movement,count)
          return
        }
        e.order=null
      }
    }
    if(grid&&e.order)reserve(grid,e,x,z,(from,to)=>onMap(to,game.settings)&&clear(nav,from,to))
    return
  }
  if(a.type==='gather'){
    const same=!!target?.hp&&e.resource===yields[target.type]
    if(kernel.harvest_return(game.harvest??0,e.load??0,!!a.returning,same)){
      const store=target?.type==='farm'?byId.get(target.granary):null
      const fallback=byId.get(a.depot)
      let town=store?.hp&&e.resource==='food'?store:fallback?.hp?fallback:nearestDepot(game,e)
      let blocked
      while(town){
        if(approach(nav,e,town,radius(town)+0.4)){
          deposit(p,e,town,target)
          delete e.source
          delete a.depot
          e.load=0
          a.returning=false
          return
        }
        // approach clears the order only when the path search failed.
        if(e.order||!game.harvest)return
        blocked??=new Set()
        blocked.add(town.id)
        town=nearestDepot(game,e,blocked)
        if(town){
          e.order=a
          delete a.path
          a.depot=town.id
        }
      }
      e.order=null
      return
    }
    // A previous worker may have exhausted this source in the same tick.
    if(game.harvest&&target?.owner===-1&&!target.hp)return
  }
  if (!target?.hp || a.type==='build' && !target.buildLeft || a.type==='repair'&&target.hp===target.maxHp) {e.order=null;return}
  if(a.type==='gather'&&target.type==='farm'&&!byId.get(target.granary)?.hp){e.order=null;return}
  if(a.flaming&&(!flamingBow(game.players[e.owner],e)||fireClass(target)!==1)){e.order=null;return}
  if(a.type==='attack'&&target.type!=='deer'&&(!hostile(game,e.owner,target.owner)||concealed(game,e.owner,target))){e.order=null;return}
  const weapon=a.type==='attack'||(a.type==='gather'&&target.type==='deer')?landWeapon(game,e):null
  const reach=weapon?kernel.weapon_reach(effectiveRange(game,e,weapon),radius(target)):
    target.type==='farm'?.5:radius(target)+.7
  const {x,z}=e
  if (!approach(nav,e,target,reach)){
    if(grid&&a.type==='attack'&&e.order)reserve(grid,e,x,z,(from,to)=>onMap(to,game.settings)&&clear(nav,from,to))
    return
  }
  if(a.type==='repair'){
    if(target.owner!==e.owner){e.order=null;return}
    joinCrew(game,nav,repairs,target,e)
  }else if(a.type==='populate'){
    const player=game.players[e.owner],before=target.type
    populate(e,target,player)
    if(before!==target.type&&player.exploration===1){
      const radius=surveyRadius(game.settings.profile,player.civilization.preset,player.epoch,target.type,player.exploration)
      if(radius)(game.surveys??=[]).push({owner:e.owner,x:target.x,z:target.z,radius})
    }
  }else if (a.type==='attack'||a.type==='gather'&&target.type==='deer') {
    strike(game,e,target,weapon,zones,contacts)
  } else if (a.type==='build') {
    if(target.planned){
      // A blueprint cannot obstruct hostile units before the first work tick.
      if(target.type!=='farm'&&game.entities.some(other=>other.owner!==e.owner&&other.hp&&
        mobile(other)&&distance(target,other)<radius(target)+radius(other)))return
      for(const other of game.entities){
        if(other.planned&&other.owner!==e.owner&&distance(target,other)<radius(target)+radius(other)+.25)
          removeSite(game,other)
      }
      delete target.planned
    }
    if(game.construction){
      joinCrew(game,nav,sites,target,e)
      return
    }
    const previous=Math.floor((target.maxHp-1)*target.buildLeft/target.buildTotal)
    target.buildLeft--
    target.hp+=previous-Math.floor((target.maxHp-1)*target.buildLeft/target.buildTotal)
    if (!target.buildLeft) e.order=target.type==='farm'?{type:'gather',target:target.id}:null
  } else gather(game,e,target,p)
}

// Keep construction progress and damage independent of the new maximum.
// A plan still starts at one HP and destroyed sites must never be revived.
function reinforce(game,owner,defence=false){
  const changed=new Set()
  for(const site of game.entities){
    if(site.owner!==owner||!site.hp||!isBuilding(site.type)||isWonder(site.type)||isFort(site.type)!==defence)continue
    let next=buildingHealth(site.type,game.players[owner],game.forts)
    if(defence&&site.ishtarBase!==undefined){
      site.ishtarBase=next
      next=fortIshtar(next,game.settings.moraleMode==='tournament',game.forts)
    }
    if(defence&&next===site.maxHp)continue
    const scale=hp=>defence?fortScale(hp,site.maxHp,next,game.forts):scaledHealth(hp,site.maxHp,next)
    if(site.buildLeft){
      changed.add(site.id)
      if(site.completedHp){
        const done=Math.min(next-1,scale(site.completedHp))
        site.hp=Math.min(done,scale(site.hp))
        site.completedHp=done
      }
    }else site.hp=scale(site.hp)
    site.maxHp=next
  }
  // Start a new pair of construction pulses when the work rate changes.
  for(const e of game.entities){
    if(e.order?.type==='build'&&changed.has(e.order.target))delete e.order.first
  }
}

function repairFleet(game){
  const docks=game.entities.filter(operationalDock)
  if(!docks.length)return
  const levels=game.players.map(dockLevel)
  for(const ship of game.entities){
    if(ship.type!=='boat'||ship.hp<=0||ship.hp>=ship.maxHp)continue
    let best=0
    const team=side(game,ship.owner)
    for(const dock of docks){
      if(game.diplomacy&&!mutual(game,ship.owner,dock.owner))continue
      best=kernel.shipyard_offer(best,levels[dock.owner],game.diplomacy?team:side(game,dock.owner),team,dock.x-ship.x,dock.z-ship.z)
    }
    ship.hp=kernel.shipyard_restore(ship.hp,ship.maxHp,best)
  }
}

export function step(game) {
  if (game.winner!==null) return
  game.tick++
  if(game.surveys)delete game.surveys
  if(game.attributes&&game.settings)finishImprovements(game)
  for(const animal of game.entities){
    if(animal.type==='carcass'&&kernel.deer_spoiled(game.tick-animal.born))animal.hp=0
    if(animal.type!=='deer')continue
    const dx=kernel.deer_stride(game.tick,-2-animal.id)
    if(!dx)continue
    const next={x:animal.x+dx,z:animal.z}
    if(Math.abs(next.x-animal.home)<=1.200001&&onMap(next,game.settings)&&
      !game.entities.some(site=>site!==animal&&site.hp&&!site.planned&&!mobile(site)&&
        distance(next,site)<radius(site)+radius(animal)))animal.x=next.x
  }
  // Resolve departures before movement, combat and production. Keep the
  // victory transition on a tick boundary for saves and replay checksums.
  if(game.players.some(p=>p.resigned))
    game.entities=game.entities.filter(e=>!game.players[e.owner]?.resigned)
  const byId=new Map(game.entities.map(e=>[e.id,e]))
  // The start-of-tick house count is shared by every attacker.
  const zones=moraleZones(game.entities,game.settings?.moraleMode)
  if(game.projectiles)impacts(game,byId,zones)
  if(game.movement>=8)for(const e of game.entities)if(e.hp&&e.behaviour&&!isTower(e))automaticPost(e)
  const grid=game.movement&&game.entities.some(e=>e.order?.type==='move'||e.order?.type==='attack')?traffic(game.entities,game.movement):null
  const moved=game.players.some(p=>p.camouflage===1)?new Set():null
  const permits=routePermits(game)
  const paths=new Map(),repairs=new Map(),sites=new Map(),contacts=contactIndex()
  if(game.volley===1)contacts.volley=new Map()
  for (const e of byId.values()) {
    if (!e.hp || e.owner===-1) continue
    if(e.type==='boat'){
      if(e.warRaft)navalStep(game,e,byId,hostile)
      else if(e.order?.type==='land')approachShore(game,e)
      else if(e.order)fish(game,e,byId)
      contacts.moved(e)
      continue
    }
    if (e.cooldown) e.cooldown--
    if(game.forts&&e.type==='tower')defend(game,e,hostile,retaliate)
    if(e.order&&e.order.type!=='conscript'&&e.order.type!=='cry'&&e.order.type!=='convert'&&e.order.type!=='invoke'){
      if(!paths.has(e.owner))paths.set(e.owner,navigation(game,e.owner))
      const previous=e.order
      const planned=previous.type==='build'&&byId.get(previous.target)?.planned
      const {x,z}=e
      work(game,e,byId,paths.get(e.owner),repairs,sites,zones,grid,contacts,permits)
      if(e.x!==x||e.z!==z){
        contacts.moved(e)
        if(moved&&e.type==='soldier')moved.add(e)
      }
      if(previous.type==='move'&&!e.order){
        if(previous.waypoints?.length){
          e.order=previous.waypoints.shift()
          if(previous.waypoints.length)e.order.waypoints=previous.waypoints
          if(game.movement>=2&&e.order.lane)shareBridge(game.entities,game.movement)
        }else if(previous.facing!==undefined)e.facing=previous.facing
      }
      if(planned&&!byId.get(previous.target)?.planned){
        paths.clear()
        contacts.moved(byId.get(previous.target))
      }
      if(previous.type==='build'&&previous!==e.order)resume(e,previous)
    }
    const job=e.queue?.[0]
    if(!job)continue
    const ship=job.kind==='boat'||job.kind==='transport'||job.kind==='warRaft'
    const graduating=job.left<=1&&(ship||specialist(job.kind)||job.kind==='villager'||job.kind==='soldier')
    const exit=graduating?(ship?launch(game,e):freeExit(game,e)):null
    job.left=kernel.production_left(job.left,graduating&&!exit)
    if(job.left)continue
    e.queue.shift()
    const p=game.players[e.owner]
    if (techById.has(job.kind)) {
      p.tech?.push(job.kind)
      if(techById.get(job.kind).site==='temple')updateClergy(game,e.owner,techById.get(job.kind))
      if(techById.get(job.kind).citizenCombat)strengthen(game,e.owner)
      if(techById.get(job.kind).fortRank)reinforce(game,e.owner,true)
      if(techById.get(job.kind).buildingHp)reinforce(game,e.owner)
      if(job.kind==='research')p.researched=true
    }
    else if (job.kind==='advance') p.epoch++
    else if(job.kind==='frigateRefit')refitFleet(game,e.owner)
    else if(job.kind==='ferryRefit'){
      p.ferryLevel=(p.ferryLevel??0)+1
      const {hp}=ferryStats(game,e.owner)
      for(const boat of game.entities){
        if(!boat.transport||boat.owner!==e.owner||!boat.hp)continue
        boat.hp=kernel.civic_health(boat.hp,boat.maxHp,hp)
        boat.maxHp=hp
      }
    }
    else if(job.kind==='refit'){
      p.boatLevel=(p.boatLevel??0)+1
      for(const boat of game.entities){
        if(boat.type==='boat'&&!boat.transport&&!boat.warRaft&&boat.owner===e.owner&&boat.hp)refit(boat,p.boatLevel,p)
      }
    }
    else if(job.kind==='upgrade'){
      completeUpgrade(game,e.owner,job.unit)
      contacts.invalidate()
    }
    else {
      const recruit=spawn(game,ship?'boat':job.kind,e.owner,exit.x,exit.z)
      if(p.insurance===1)recruit.insured=job.trainedAs??job.unit??job.kind
      if(job.kind==='warRaft'){
        const {hp}=frigateStatsFor(p,p.frigateLevel??0)
        Object.assign(recruit,{warRaft:true,cooldown:0,hp,maxHp:hp})
        if(p.frigateLevel)recruit.frigateLevel=p.frigateLevel
      }
      if(job.kind==='transport'){
        const {hp}=ferryStats(game,e.owner)
        Object.assign(recruit,{transport:true,passengers:[],hp,maxHp:hp})
      }
      if(job.kind==='boat'&&(p.boatLevel||p.civilization))refit(recruit,p.boatLevel??0,p)
      if(job.unit){
        const type=catalogue(game.settings.profile).byId.get(job.unit)
        equip(recruit,type,levels(game.settings.profile,p,type),p)
        if(isTower(recruit))recruit.passengers=[]
      }
      // Recheck exhausted sources and worker limits at graduation. On a
      // rejected assignment the recruit stays idle at the safe exit.
      if(e.rally)command(game,e.owner,{...e.rally,ids:[recruit.id]})
    }
  }
  if(moved)updateCover(game,byId.values(),moved)
  const fallen=resolveVolley(game,contacts.volley)
  for(const [site,crew] of sites)construct(site,crew.filter(e=>e.hp))
  for(const [site,crew] of repairs){
    const cost=repairCosts(site.type,game.forts,game.players[site.owner])
    repair(site,crew.filter(e=>e.hp),game.players[site.owner],cost)
  }
  if(game.faith)faithStep(game,byId,hostile)
  // Resolve after movement and conversions. Charge only for a valid change.
  if(game.scenario===4){
    const hero=byId.get(game.mission.consul)
    if(hero?.order?.type==='conscript'){
      const order=hero.order,worker=byId.get(order.target),p=game.players[0]
      if(!canConscript(game,hero,worker))hero.order=null
      else if(!--order.left){
        hero.order=null
        if(pay(p,'conscript',{gold:kernel.conscription_gold()})){
          const troop=catalogue('AoC').byId.get('pilum')
          worker.type='soldier'
          worker.order=null
          delete worker.load
          delete worker.resource
          equip(worker,troop,levels('AoC',p,troop),p)
        }
      }
    }
  }
  if(game.heroes>=4)cryStep(game,byId,hostile)
  const care=game.heroes>=3&&kernel.strategist_pulse(game.tick)?fieldCare(game,byId):null
  if(game.medicine&&kernel.medical_pulse(game.tick))heal(game,care)
  if(game.shipyard&&kernel.shipyard_pulse(game.tick))repairFleet(game)
  if(game.harvest&&game.entities.some(e=>e.owner===-1&&!e.hp)){
    replaceDepleted(game,byId,(worker,source)=>{
      const nav=paths.get(worker.owner)??navigation(game,worker.owner)
      return clear(nav,worker,source)||route(nav,worker,source)!==null
    })
  }
  game.entities=game.entities.filter(e=>{
    if(e.hp>0)return true
    if(e.insured||e.passengers?.length)settleLoss(game,e)
    return false
  })
  if(game.wonders)wonderStep(game)
  if(game.scenario)advanceScenario(game,spawn)
  if(game.players.length>1&&game.winner===null){
    // Same four bits per seat as the lobby. No teams means free-for-all.
    const teams=game.teams?.reduce((word,team,i)=>word|(team<<(4*i)),0)??0x76543210
    const alive=activeMask(contenders(game))
    const winner=game.diplomacy?coalitionWinner(game.stances,alive):kernel.conquest(game.players.length,teams,alive)
    if(winner>=0&&game.diplomacy)game.victors=alive
    if(fallen&&kernel.volley_draw(alive,fallen))game.winner=-1
    else if(winner>=0)game.winner=winner
    else if(game.wonders)advanceWonders(game,alive)
  }
}
