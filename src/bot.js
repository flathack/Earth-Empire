import {warriors,warriorRank,canTrainWarrior,nextWarrior} from '../web/warriors.js'
import {population} from '../web/population.js'
import {ferryStats,hasRefits} from '../web/cargo.js'
import {civilianTraining,troopTraining} from '../web/civilizations.js'
import {expedition,counter,islandOrders,breachTarget} from './expedition.js'
import {kernel} from '../web/kernel.js'
import {assignWork,availableWorker} from './workforce.js'
import {farmOrder,farmPairWood} from './bot-farms.js'
import {hasRiver,isGenerated,landSegment,worldSize} from '../web/terrain-rules.js'
import {visionAt} from './visibility.js'
import {checkSite,footprint,buildPrice} from '../web/construction.js'
import {isTown,isDepot} from '../web/civic.js'
import {barracksOptions,defaultTroop,canBuildStable,productionOptions} from '../web/army.js'
import {advancement} from '../web/epochs.js'
import { costs, hostile } from './sim.js'

// Scenario opponent. Decisions depend solely on the current player's
// view. All orders still go through the normal server checks, costs and queues.
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
const nearest = (from,items) => items.reduce((best,e) =>
  !best || distance(from,e)<distance(from,best) ? e : best, null)
const defenceRadius=kernel.defence_radius()
const threat = { soldier:0, priest:0, prophet:0, villager:1, barracks:2, stable:2, archery:2, siege:2, temple:2, boat:2, house:3, town:3, capital:3, hospital:3, dock:3, settlement:4, granary:4, university:4, farm:5 }

// Manual p. 30 describes Medium as the default. AoC readme_aoc.txt
// (Difficulty Settings) specifies relative aggression and frequency. Neither
// source nor the extracted unit AI transitions gives strategic wave timings.
// These 10 Hz river-scenario timings and army sizes are provisional for both
// profiles. They do not alter economic costs or the rate of production.
const easy={launch:900,limit:8}
const medium={launch:600,limit:10}
const hard={launch:300,limit:14}

const smallIslands=settings=>isGenerated(settings)&&settings.terrainKind===5
const depotRadius=footprint({type:'settlement',owner:0})
const barracksRadius=footprint({type:'barracks',owner:0})
const directions=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)])
const barracksSites=[[0,-8],[-6,-7],[6,-7],[-12,0],[12,0],[0,13]]
// Start groves turn with each camp. Try the remaining approaches too.
const generatedSites=barracksSites.concat(directions.map(([x,z])=>[9*x,9*z]))

function siteFor(town,view,reserved,dock) {
  const {entities,settings}=view
  const side=Math.sign(town.z)||1
  const generated=isGenerated(settings)
  const offsets=generated?generatedSites:barracksSites
  const coastal=site=>kernel.coastal_barracks(distance(site,dock),distance(site,town))
  const inland=dock&&entities.some(e=>e.type==='barracks'&&e.owner===town.owner&&coastal(e))
  let fallback
  for(let i=0;i<offsets.length+(reserved||dock?32:0);i++){
    const slot=i-offsets.length
    const [dx,dz]=offsets[i]??[kernel.mining_offset(slot,0,false),kernel.mining_offset(slot,1,false)]
    const x=town.x+side*dx, z=town.z+side*dz
    const site={x,z}
    if(slot>=0&&!reserved&&!inland&&!coastal(site))continue
    if(generated){
      if(visionAt(view,x,z)!=='2'||checkSite(entities,town.owner,'barracks',site,settings).error)continue
    }else if(Math.abs(x)>48 || Math.abs(z)>48 || (hasRiver(settings)&&Math.abs(z)<6))continue
    if (entities.every(e=>distance(e,site)>=(isDepot(e.type)?5.25:
        e.type==='barracks'||e.type==='archery'||e.type==='stable'||e.type==='siege'||e.type==='university'?4.25:e.owner<0?3.05:2.35))){
      if(!reserved||!kernel.site_overlaps(x-reserved.x,z-reserved.z,barracksRadius,depotRadius,false))return site
      fallback??=site
    }
  }
  return fallback
}

// Place a depot just beyond a worked mine. The mineral deposit bonus
// requires a source within sqrt(20) metres. Leave the town side open for
// miners and test every candidate against the same rules as human orders.
function miningSite(view,town,workers,resources,own,visible,planning=false){
  const depots=own.filter(e=>isDepot(e.type))
  if(depots.length>=2)return
  const mines=resources.filter(e=>['iron','gold','stone'].includes(e.type)&&
    e.hp>=100&&distance(town,e)>=8&&(!hasRiver(view.settings)||e.z*town.z>0)&&
    !visible.some(enemy=>distance(enemy,e)<12))
  for(const mine of mines){
    const miner=workers.find(w=>w.order?.type==='gather'&&w.order.target===mine.id&&(planning||availableWorker(w)))
    // The first ferry can redirect the entire workforce to timber. Keep
    // room for the depot even before a miner resumes work.
    if(!miner&&!(planning&&hasRefits(view.transport)))continue
    if(smallIslands(view.settings)){
      const docks=own.filter(e=>e.type==='dock')
      const harbourDistance=point=>Math.min(...docks.map(d=>distance(d,point)))
      const near=harbourDistance(mine)
      let best,score=-1
      for(let i=0;i<32;i++){
        const x=mine.x+kernel.mining_offset(i,0,true),z=mine.z+kernel.mining_offset(i,1,true)
        if(visionAt(view,x,z)!=='2'||checkSite(view.entities,town.owner,'settlement',{x,z},view.settings).error)continue
        if(visible.some(e=>distance(e,{x,z})<12)||!landSegment(view.settings,mine,{x,z}))continue
        const gap=harbourDistance({x,z})-depotRadius-footprint({type:'dock',owner:town.owner})
        const value=kernel.mining_score(gap,near,distance(town,{x,z}))
        if(value>score){
          best=planning?{x,z}:{type:'build',ids:[miner.id],kind:'settlement',x,z}
          score=value
          if(!value)break
        }
      }
      if(best)return best
      continue
    }
    const bearing=Math.atan2(mine.z-town.z,mine.x-town.x)
    for(const offset of [0,1,-1,2,-2,3,-3,4,-4]){
      const angle=bearing+offset*Math.PI/8
      const x=mine.x+4.25*Math.cos(angle),z=mine.z+4.25*Math.sin(angle)
      if(visionAt(view,x,z)!=='2'||checkSite(view.entities,town.owner,'settlement',{x,z},view.settings).error)continue
      return {type:'build',ids:[miner.id],kind:'settlement',x,z}
    }
  }
}

function explore(view,origin,units,patrol) {
  // Probe the far bank opposite our own base first. If empty, sweep unexplored
  // land. No map of player starts or hidden entity positions is available.
  function unknown(x,z) {
    return visionAt(view,x,z)==='0'
  }
  const x=Math.round(-origin.x), z=Math.round(-origin.z)
  if(isGenerated(view.settings)){
    const {settings}=view,scout=units[0]
    const reachable=p=>landSegment(settings,scout,p)
    if(unknown(x,z)&&reachable({x,z}))return {x,z}
    // Avoid repeatedly ordering a march to the opposite island. Start near
    // the scout, stopping when an unexplored patch of dry ground is found.
    const edge=worldSize(settings)/2
    for(let r=11;r<=2*edge;r+=11){
      for(const [dx,dz] of directions){
        const point={x:scout.x+r*dx,z:scout.z+r*dz}
        if(Math.max(Math.abs(point.x),Math.abs(point.z))>=edge||!unknown(point.x,point.z))continue
        if(reachable(point))return point
      }
    }
    // With no base left, opponents can walk back into explored fog.
    // Only split forces patrol, so a lone guard remains free for pickup.
    if(patrol){
      for(let i=0;i<directions.length;i++){
        const [dx,dz]=directions[kernel.expedition_patrol(view.tick,scout.id,i)]
        const point={x:scout.x+11*dx,z:scout.z+11*dz}
        if(reachable(point))return point
      }
    }
    return null
  }
  if (unknown(x,z)) return {x,z}
  const frontier=[]
  for(let z=-44; z<=44; z+=11) {
    if (!z&&hasRiver(view.settings)) continue
    for(let x=-44; x<=44; x+=11) if (unknown(x,z)) frontier.push({x,z})
  }
  return nearest(units[0],frontier) ?? {x,z}
}

function focus(result,army,visible,island) {
  const rank=e=>threat[e.type]??5
  const priority=Math.min(...visible.map(rank))
  const first=nearest(army[0],visible.filter(e=>rank(e)===priority))
  const target=first&&island?breachTarget(island,army,first):first
  if (!target) return
  const ids=army.filter(e=>e.order?.type!=='attack' || e.order.target!==target.id).map(e=>e.id)
  if (ids.length) result.push({type:'attack',ids,target:target.id})
}

function deploy(result,view,{level,patrol,army,town,barracks,enemies,visible}) {
  if (!army.length) return
  const nearby=town&&level!==medium?visible.filter(e=>distance(e,town)<=defenceRadius):[]
  if (level===easy && town) {
    // Defend immediately, otherwise keep a guard and dispatch occasional
    // waves. Existing attacks finish before the next target is considered.
    if (nearby.length) return focus(result,army,nearby)
    if (view.tick<level.launch || view.tick%(visible.length?30:100)!==0) return
    const guard=army.length>2?nearest(town,army):null
    army=army.filter(e=>e!==guard&&e.order?.type!=='attack')
    if (!army.length) return
  }
  if (visible.length) {
    // Avoid pulling the entire assault back across the river to chase a
    // single raider. Split only if there are also confirmed targets ahead.
    if (level===hard && army.length>=4 && nearby.length && nearby.length<visible.length) {
      const field=visible.filter(e=>!nearby.includes(e))
      const ordered=army.slice().sort((a,b)=>distance(a,town)-distance(b,town))
      const defenders=Math.min(Math.floor(army.length/2),nearby.length+1)
      focus(result,ordered.slice(0,defenders),nearby)
      focus(result,ordered.slice(defenders),field)
    } else focus(result,army,visible)
  } else if (view.tick>=level.launch || !town) {
    const ready=army.filter(e=>!e.order)
    if (ready.length) {
      const origin=town??barracks[0]??army[0]
      const goal=nearest(ready[0],enemies) ?? explore(view,origin,ready,patrol)
      if(!goal)return
      const move={type:'move',ids:ready.map(e=>e.id),x:goal.x,z:goal.z}
      if (level===hard) move.engage=true
      result.push(move)
    }
  }
}

function canExpand(view,player,raid,funds){
  const p=view.players[player]
  const needs=[!!raid,p.epoch+1,funds.food,funds.wood,Math.min(funds.gold,funds.iron),buildPrice('barracks',p).wood]
  // Earlier replays retain the old reserve based on two legacy transports.
  if(!(p.civilization?.version>=18))return kernel.island_expansion(...needs,farmPairWood(p))
  const reserve=farmPairWood(p)+buildPrice('dock',p).wood+2*ferryStats(view,player).wood
  return kernel.island_expansion_quote(...needs,reserve)
}

export function botCommands(view,player) {
  const p=view.players[player]
  if (!p || p.resigned || view.winner!==null) return []
  const difficulty=view.settings?.difficulty
  const level=difficulty==='easy'?easy:difficulty==='hard'?hard:medium
  const own=view.entities.filter(e=>e.owner===player)
  const town=own.find(e=>isTown(e.type))
  const barracks=own.filter(e=>e.type==='barracks')
  const workers=own.filter(e=>e.type==='villager')
  const troops=own.filter(e=>e.type==='soldier')
  const enemies=view.entities.filter(e=>hostile(view,player,e.owner))
  const visible=enemies.filter(e=>!e.remembered)
  const resources=view.entities.filter(e=>e.owner===-1 && !e.remembered)
  const result=[]
  const next=advancement(p,view.settings)
  const required=next?.required??2
  const funds={...p}
  const pay = (kind,price) => {
    const entries=Object.entries(price??(kind==='advance'?next.price:costs[kind]))
    if (!entries.every(([key,n])=>funds[key]>=n)) return false
    for (const [key,n] of entries) funds[key]-=n
    return true
  }
  const raid=town&&visible.some(e=>e.type==='soldier'&&distance(e,town)<=defenceRadius)
  const crossing=expedition(view,town,own)
  const building=own.find(e=>e.buildLeft)
  if(town&&crossing&&kernel.fishing_boat(p.epoch,view.settings.profile==='AoC',0)){
    const {dock,site,ships,aboard}=crossing
    const {wood}=ferryStats(view,player)
    const fleet=kernel.expedition_fleet_quote(view.settings.terrainKind===4,troops.length+aboard,funds.wood,p.epoch,view.tick,wood,buildPrice('dock',p).wood)
    if(!dock&&!building){
      const worker=nearest(site,workers.filter(availableWorker))
      if(worker&&pay('dock',buildPrice('dock',p)))result.push({type:'build',ids:[worker.id],kind:'dock',...site})
    }else if(dock&&!dock.buildLeft&&!dock.queue.length&&ships.length<fleet&&pay('transport',{wood})){
      result.push({type:'train',ids:[dock.id],kind:'transport'})
    }
  }
  if(town&&!result.length&&!building&&workers.length){
    const order=farmOrder(view,town,own,workers,resources,visible)
    if(order&&(order.type==='gather'||pay(order.kind,buildPrice(order.kind,p))))result.push(order)
  }
  const builders=workers.filter(w=>availableWorker(w)&&
    !own.some(e=>e.type==='farm'&&w.order?.target===e.id)).sort((a,b)=>Number(!!a.order)-Number(!!b.order))
  if(town&&!result.length&&!building&&workers.length>=4&&barracks.length>=2&&
    funds.wood>=buildPrice('settlement',p).wood+(barracks.length<required?buildPrice('barracks',p).wood:0)){
    const site=miningSite(view,town,workers,resources,own,visible)
    if(site&&pay('settlement',buildPrice('settlement',p)))result.push(site)
  }
  if (town && !result.length && builders.length) {
    if (building && !workers.some(e=>e.order?.type==='build' && e.order.target===building.id)) {
      result.push({ type:'build',ids:[builders[0].id],target:building.id })
    } else if (!building&&barracks.length<required) {
      const reserved=smallIslands(view.settings)&&barracks.length===1&&
        miningSite(view,town,workers,resources,own,visible,true)
      const dock=smallIslands(view.settings)&&next&&canExpand(view,player,raid,funds)&&own.find(e=>e.type==='dock')
      const site=siteFor(town,view,reserved,dock)
      if(site&&pay('barracks',buildPrice('barracks',p))){
        if(dock){
          const rank=w=>kernel.expansion_builder(!w.order,
            resources.some(e=>e.id===w.order?.target&&e.type==='tree'))
          builders.sort((a,b)=>rank(a)-rank(b))
        }
        result.push({type:'build',ids:[builders[0].id],kind:'barracks',...site})
      }
    }
  }

  // The town pays first in peacetime. Under direct attack spend on
  // immediately available defenders before starting long civic projects.
  const stable=own.find(e=>e.type==='stable')
  // Establish a second production line after securing the age prerequisites.
  if(view.stable&&town&&!stable&&!building&&!result.length&&!raid&&!crossing&&
    canBuildStable(p)&&barracks.length>=Math.max(2,required)&&funds.wood>=buildPrice('stable',p).wood+buildPrice('settlement',p).wood&&builders.length&&workers.length>=4&&troops.length>=3){
    const place=siteFor(town,view)
    if(place&&pay('stable',buildPrice('stable',p)))result.push({type:'build',ids:[builders[0].id],kind:'stable',...place})
  }
  const ready=barracks.filter(b=>!b.buildLeft)
  let strength=troops.length+(crossing?.aboard??0)+ready.reduce((n,b)=>n+b.queue.filter(j=>j.kind==='soldier').length,0)
  const defend=kernel.defend_first(!!raid,strength,level.limit,ready.some(b=>!b.queue.length))
  function warriorOrder(){
    if(![2,3,4,5].includes(view.heroes)||p.epoch<3||!p.researched)return false
    const upgrade=nextWarrior(view,player)
    if(upgrade&&own.some(e=>e.queue?.some(j=>j.kind==='upgrade'&&j.unit===upgrade.id)))return false
    const plan=kernel.warrior_plan(p.epoch,!!raid,workers.length,strength,level.limit,!!upgrade,
      !upgrade&&canTrainWarrior(view,player)&&population(view,player).free>0)
    if(!plan)return false
    const unit=plan===2?upgrade:warriors[warriorRank(view,player)-3]
    const price=plan===2?unit.upgrade.price:unit.price
    if(Object.entries(price).some(([k,n])=>!kernel.reserve_covers(funds[k],n,next?.price[k]??0)))return false
    if(!pay(unit.id,price))return false
    result.push({type:plan===2?'upgrade':'train',ids:[town.id],kind:unit.id})
    if(plan===1)strength++
    return true
  }
  function civicOrders(){
    if (!town || town.queue.length) return
    if (p.epoch>=3 && !p.researched && pay('research')) result.push({type:'research',ids:[town.id]})
    else if (warriorOrder()) return
    else if (next && ready.length>=required && pay('advance'))
      result.push({type:'advance',ids:[town.id]})
    else if (workers.length<6 && (workers.length<3 || p.epoch>=4) && pay('villager',civilianTraining(p,'villager').price))
      result.push({type:'train',ids:[town.id],kind:'villager'})
  }
  if(!defend)civicOrders()
  const saving=town&&next&&!town.queue.some(j=>j.kind==='advance')&&!result.some(o=>o.type==='advance')&&
    kernel.reserve_epoch(raid,barracks.length,required,funds.gold,funds.iron,next.price.gold,next.price.iron)
  const guardReady=()=>kernel.guard_ready(strength,level.limit)
  function militaryPurchase(kind,price=costs[kind]){
    if(saving&&guardReady()&&Object.entries(price).some(([k,n])=>
      !kernel.reserve_covers(funds[k],n,next.price[k]??0)))return false
    return pay(kind,price)
  }
  const profile=view.settings?.profile
  const fallback=p.upgrades&&defaultTroop(profile,p)
  const visibleSoldiers=visible.filter(e=>e.type==='soldier')
  const enemySoldier=town?nearest(town,visibleSoldiers):visibleSoldiers[0]
  const troop=fallback?counter(profile,p,enemySoldier,fallback,funds):fallback
  const offers=p.upgrades?barracksOptions(profile,p).upgrade:[]
  const busy=new Set(barracks.flatMap(b=>b.queue.filter(j=>j.kind==='upgrade').map(j=>j.unit)))
  if(view.stable&&stable&&!stable.buildLeft&&!stable.queue.length&&canBuildStable(p)){
    const options=productionOptions(view.settings,p,'stable',view.stable)
    const upgrade=options.upgrade.find(u=>troops.some(t=>t.unit===u.previous))
    const ranged=options.train.find(u=>u.range>1)
    const escort=options.train.find(u=>u.gear==='spear'&&u.range<=1&&enemySoldier)??options.train[0]
    const rider=ranged&&!troops.some(t=>t.unit===ranged.id)?ranged:escort
    if(upgrade&&militaryPurchase('upgrade',upgrade.upgrade.price))
      result.push({type:'upgrade',ids:[stable.id],kind:upgrade.id})
    else if(rider&&strength<level.limit&&population(view,player).free>=2&&militaryPurchase('soldier',view.stable===2?troopTraining(p,rider).price:rider.price)){
      result.push({type:'train',ids:[stable.id],kind:rider.id})
      strength++
    }
  }
  for (const b of barracks) {
    if (b.buildLeft || b.queue.length || strength>=level.limit) continue
    if (next && p.epoch<=3 && !town?.queue.some(j=>j.kind==='advance') && strength>=5 &&
        !visible.length && town) continue
    const upgrade=offers.find(u=>!busy.has(u.id)&&troops.some(t=>t.unit===u.previous))
    if((!defend||guardReady())&&upgrade&&militaryPurchase('upgrade',upgrade.upgrade.price)){
      result.push({type:'upgrade',ids:[b.id],kind:upgrade.id})
      busy.add(upgrade.id)
      continue
    }
    if (militaryPurchase('soldier',troop?.price)) {
      result.push({type:'train',ids:[b.id],kind:troop?.id??'soldier'})
      strength++
    }
  }

  if(defend)civicOrders()
  if(town)assignWork({view,player,town,barracks,troops,workers,orders:result,
    limit:level.limit,troop,offers,next},funds,resources)
  const army=!town && !troops.length ? workers : troops
  if(crossing)islandOrders(result,view,crossing,army,visible.filter(e=>e.type in threat),level.launch,
    (orders,units,goals)=>focus(orders,units,goals,view),
    (units,local,patrol)=>deploy(result,view,{level,patrol,army:units,barracks:[],visible:[],
      enemies:enemies.filter(e=>e.remembered&&e.type in threat&&local(e))}))
  else deploy(result,view,{level,army,town,barracks,enemies,visible})
  return result
}
