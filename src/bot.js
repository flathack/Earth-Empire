import {metalPrice} from '../web/metallurgy.js'
import {explore} from './scouting.js'
import {decide} from './planning.js'
import {armyLevel,knownTarget,nearTown,deployment,selectTarget} from './deployment.js'
import {purchaseOrders} from './purchases.js'
import {ferryStats} from '../web/cargo.js'
import {expedition,islandOrders,breachTarget} from './expedition.js'
import {kernel} from '../web/kernel.js'
import {assignWork,availableWorker,remainingPlaces} from './workforce.js'
import {farmOrder,farmPairWood} from './bot-farms.js'
import {siteFor,miningSite,smallIslands} from './bot-sites.js'
import {buildPrice} from '../web/construction.js'
import {isTown} from '../web/civic.js'
import {canBuildStable} from '../web/army.js'
import {advancement} from '../web/epochs.js'
import { hostile } from './sim.js'

// Scenario opponent. Decisions depend solely on the current player's
// view. All orders still go through the normal server checks, costs and queues.
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
const nearest = (from,items) => items.reduce((best,e) =>
  !best || distance(from,e)<distance(from,best) ? e : best, null)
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
  const needs=[!!raid,p.epoch+1,funds.food,funds.wood,kernel.expansion_minerals(funds.gold,funds.iron,p.metallurgy===1),buildPrice('barracks',p).wood]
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
        const site=siteFor(town,view,undefined,undefined,'stable')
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
    const entries=Object.entries(metalPrice(funds,price))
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
  const town=own.find(e=>isTown(e.type)&&!e.buildLeft)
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
