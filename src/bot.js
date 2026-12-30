import {decide} from './planning.js'
import {armyLevel,knownTarget,nearTown,deployment,selectTarget} from './deployment.js'
import {purchaseOrders} from './purchases.js'
import {ferryStats,hasRefits} from '../web/cargo.js'
import {expedition,islandOrders,breachTarget} from './expedition.js'
import {kernel} from '../web/kernel.js'
import {assignWork,availableWorker,remainingPlaces} from './workforce.js'
import {farmOrder,farmPairWood} from './bot-farms.js'
import {hasRiver,isGenerated,landSegment,worldSize} from '../web/terrain-rules.js'
import {visionAt} from './visibility.js'
import {checkSite,footprint,buildPrice} from '../web/construction.js'
import {isTown,isDepot} from '../web/civic.js'
import {canBuildStable} from '../web/army.js'
import {advancement} from '../web/epochs.js'
import { hostile } from './sim.js'

// Scenario opponent. Decisions depend solely on the current player's
// view. All orders still go through the normal server checks, costs and queues.
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
const nearest = (from,items) => items.reduce((best,e) =>
  !best || distance(from,e)<distance(from,best) ? e : best, null)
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
  const first=selectTarget(army[0],visible)
  const target=first&&island?breachTarget(island,army,first):first
  if (!target) return
  const ids=army.filter(e=>e.order?.type!=='attack' || e.order.target!==target.id).map(e=>e.id)
  if (ids.length) result.push({type:'attack',ids,target:target.id})
}

function deploy(result,view,{level,patrol,army,town,barracks,enemies,visible}) {
  if (!army.length) return
  const {mission,main,field,home,away}=deployment(level,view.tick,town,army,visible)
  if(!main.length)return
  if(mission==='split'){
    focus(result,main,home)
    focus(result,field,away)
  }else if(mission==='attack'||mission==='defend'){
    focus(result,main,mission==='defend'?home:visible)
  }else if(mission==='scout'||mission==='advance'){
    const origin=town??barracks[0]??army[0]
    const goal=nearest(main[0],enemies)??explore(view,origin,main,patrol)
    if(!goal)return
    const move={type:'move',ids:main.map(e=>e.id),x:goal.x,z:goal.z}
    if(mission==='advance')move.engage=true
    result.push(move)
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

// Probe only the alternatives requested by Rust. Geometry uses the same
// unsnapped world coordinates and visible obstacles as before.
function constructionOrder({view,player,town,barracks,stable,own,workers,troops,
  next,required,raid,crossing,resources,visible},funds){
  const p=view.players[player]
  const building=own.find(e=>e.buildLeft)
  const builders=workers.filter(w=>availableWorker(w)&&
    !own.some(e=>e.type==='farm'&&w.order?.target===e.id)).sort((a,b)=>Number(!!a.order)-Number(!!b.order))
  const dock=crossing?.dock
  const ferry=crossing&&ferryStats(view,player).wood
  const projects=decide(kernel.construction_plan,{
    epoch:p.epoch,expansion:view.settings?.profile==='AoC',tick:view.tick,wood:funds.wood,
    workers:workers.length,troops:troops.length,builder:!!builders.length,building:!!building,
    staffed:!!building&&workers.some(w=>w.order?.type==='build'&&w.order.target===building.id),
    barracks:barracks.length,required,raid,stable:!!stable,stable_available:!!view.stable&&canBuildStable(p),
    depot_price:buildPrice('settlement',p).wood,barracks_price:buildPrice('barracks',p).wood,
    stable_price:buildPrice('stable',p).wood,
    crossing:crossing?{short:view.settings.terrainKind===4,aboard:crossing.aboard,ships:crossing.ships.length,
      dock:!!dock,idle:!!dock&&!dock.buildLeft&&!dock.queue.length,space:remainingPlaces(view,player,[])>0,
      ferry,port:buildPrice('dock',p).wood}:null
  })
  function probe(project){
    switch(project){
      case 'Dock': {
        const worker=nearest(crossing.site,workers.filter(availableWorker))
        if(worker)return {type:'build',ids:[worker.id],kind:'dock',...crossing.site}
        return
      }
      case 'Transport': return {type:'train',ids:[dock.id],kind:'transport'}
      case 'Resume': return {type:'build',ids:[builders[0].id],target:building.id}
      case 'Agriculture': return farmOrder(view,town,own,workers,resources,visible)
      case 'Depot': return miningSite(view,town,workers,resources,own,visible)
      case 'Barracks': {
        const reserved=smallIslands(view.settings)&&barracks.length===1&&
          miningSite(view,town,workers,resources,own,visible,true)
        const harbour=smallIslands(view.settings)&&next&&canExpand(view,player,raid,funds)&&own.find(e=>e.type==='dock')
        const site=siteFor(town,view,reserved,harbour)
        if(!site)return
        if(harbour){
          const rank=w=>kernel.expansion_builder(!w.order,
            resources.some(e=>e.id===w.order?.target&&e.type==='tree'))
          builders.sort((a,b)=>rank(a)-rank(b))
        }
        return {type:'build',ids:[builders[0].id],kind:'barracks',...site}
      }
      case 'Stable': {
        const site=siteFor(town,view)
        if(site)return {type:'build',ids:[builders[0].id],kind:'stable',...site}
        return
      }
      default: throw new Error('Unknown construction project '+project)
    }
  }
  for(const project of projects){
    const order=probe(project)
    if(!order)continue
    if(!order.kind)return order
    const price=order.kind==='transport'?{wood:ferry}:buildPrice(order.kind,p)
    const entries=Object.entries(price)
    if(!entries.every(([key,n])=>funds[key]>=n))continue
    for(const [key,n] of entries)funds[key]-=n
    return order
  }
}

export function botCommands(view,player) {
  const p=view.players[player]
  if (!p || p.resigned || view.winner!==null) return []
  const level=armyLevel(view.settings?.difficulty)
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
  const raid=town&&visible.some(e=>e.type==='soldier'&&nearTown(e,town))
  const crossing=expedition(view,town,own)
  const stable=own.find(e=>e.type==='stable')
  if(town){
    const order=constructionOrder({view,player,town,barracks,stable,own,workers,troops,
      next,required,raid,crossing,resources,visible},funds)
    if(order)result.push(order)
  }
  const soldiers=visible.filter(e=>e.type==='soldier')
  const enemy=town?nearest(town,soldiers):soldiers[0]
  const {troop,offers}=purchaseOrders({view,player,town,barracks,stable,own,workers,troops,level,
    next,required,raid,enemy,visible,aboard:crossing?.aboard??0},funds,result)
  if(town)assignWork({view,player,town,barracks,troops,workers,orders:result,
    limit:level.limit,troop,offers,next},funds,resources)
  const army=!town && !troops.length ? workers : troops
  if(crossing)islandOrders(result,view,crossing,army,visible.filter(knownTarget),level.launch,
    (orders,units,goals)=>focus(orders,units,goals,view),
    (units,local,patrol)=>deploy(result,view,{level,patrol,army:units,barracks:[],visible:[],
      enemies:enemies.filter(e=>e.remembered&&knownTarget(e)&&local(e))}))
  else deploy(result,view,{level,army,town,barracks,enemies,visible})
  return result
}
