import {metalPrice,shiftPrice} from './metallurgy.js'
import {stable} from './stable.js'
import {thirdWord} from './civilizations.js'
import {workshop} from './siege.js'
import {isTown} from './civic.js'
import {kernel} from './kernel.js'
import {hasRiver,isGenerated,worldSize,terrainSite,landing} from './terrain-rules.js'
import {archeryRange} from './archery.js'
import {wonders,isWonder,arenaVersion} from './wonders.js'
import {forts,fortLatest,fortSupported,isFort,fortSpec,fortRefund,fortCosts} from './forts.js'
export const buildings={
  ...forts,
  ...Object.fromEntries(Object.entries(wonders).map(([kind,[,metal]])=>
    [kind,{wood:500,stone:500,[metal]:500,ticks:1800,hp:3500}])),
  airfield:{wood:kernel.airfield_stat(3),ticks:kernel.airfield_stat(4),hp:kernel.airfield_stat(2)},
  navalYard:{wood:kernel.yard_wood(),ticks:kernel.yard_ticks(),hp:kernel.yard_hp(false)},
  dock:{wood:kernel.dock_wood(),ticks:kernel.dock_ticks(),hp:kernel.dock_hp()},
  house:{wood:kernel.house_stat(0),stone:kernel.house_stat(1),ticks:kernel.house_stat(2),hp:kernel.house_stat(3)},
  settlement:{wood:kernel.civic_build_wood(false),ticks:kernel.civic_build_ticks()},
  stable,
  siege:workshop,
  barracks:{wood:kernel.civic_build_wood(true),ticks:kernel.civic_build_ticks()},
  archery:{wood:archeryRange.price.wood,ticks:archeryRange.ticks},
  farm:{wood:kernel.crop_stat(false,0),ticks:kernel.crop_stat(false,1)},
  temple:{wood:225,stone:50,ticks:200,hp:1000},
  hospital:{wood:250,stone:100,ticks:220,hp:1000},
  university:{wood:175,stone:50,ticks:110,hp:1000},
  granary:{wood:kernel.crop_stat(true,0),ticks:kernel.crop_stat(true,1)}
}

export const buildingCosts=Object.fromEntries(Object.entries(buildings).map(([type,{ticks,hp,...price}])=>
  [type,price]))

export function buildPrice(kind,player,revision=fortLatest){
  const price=isFort(kind)?fortCosts(kind,revision):buildingCosts[kind==='town'?'settlement':kind]
  const third=thirdWord(player?.civilization?.mask)
  if(!price||!third)return price
  return Object.fromEntries(Object.entries(price).map(([key,value])=>[key,kernel.civ_build_cost(third,value)]))
}

export function buildTicks(kind,player,revision=fortLatest){
  const spec=isFort(kind)?fortSpec(kind,revision):buildings[kind==='town'?'settlement':kind]
  return spec?kernel.civ_build_time(thirdWord(player?.civilization?.mask),spec.ticks):0
}

export function repairCosts(type,revision,player){
  return buildPrice(isTown(type)?'settlement':type,player,revision)
}

export function repairEstimate(site,workers,player,revision){
  const costs=repairCosts(site.type,revision,player)
  if(!costs||!workers||site.buildLeft||!site.hp||site.hp>=site.maxHp)return []
  const quotes=Object.entries(costs).map(([key,cost])=>{
    const ptr=kernel.repair_estimate(site.maxHp,site.maxHp-site.hp,workers,cost)
    const [,required,charge]=new Float64Array(kernel.memory.buffer,ptr,3)
    return {key,required,charge}
  })
  return repairPayment(player,quotes)
}

export function repairPayment(player,quotes){
  const price=field=>metalPrice(player,Object.fromEntries(quotes.map(q=>[q.key,q[field]])))
  const required=price('required'),charge=price('charge')
  return Object.keys(required).map(key=>({key,required:required[key],charge:charge[key]??0,
    shortfall:Math.max(0,required[key]-player[key])}))
}

// Until verified in a live match, round down the unused share per resource.
export function refund(site,resource='wood',revision=fortLatest,player){
  const cost=shiftPrice(buildPrice(site.type,player,revision),site.metalShift)?.[resource]??0
  if(isFort(site.type))return fortRefund(site.type,cost,site.buildLeft,site.buildTotal,revision)
  return kernel.building_refund(cost,site.buildLeft,site.buildTotal)
}

export const isShoreBuilding=type=>type==='dock'||type==='navalYard'

// The Rust kernel versions footprints by combat object, independent of the
// training command. Omit the tag on compact maps and legacy saves.
const housingObjects=new Map(Object.entries({
  house:37,barracks:34,temple:39,hospital:62,university:60,granary:52,
  settlement:43,town:35,capital:41,farm:42,archery:54,stable:64,siege:63
}))
export function housingVersion(type,revision){
  const object=housingObjects.get(type)
  if(object&&revision>0)return kernel.housing_tag(object,revision)||undefined
}

export function footprint(e){
  if(e.housing===2)return kernel.barracks_radius()
  if(e.type==='airfield')return kernel.airfield_radius()
  if(e.housing===1)return kernel.housing_radius()
  if(e.type==='wall')return .7
  if(e.type==='gate'||e.type==='tower')return 1.25
  if(arenaVersion(e.type,e.arena))return kernel.arena_radius()
  if(isWonder(e.type))return 4
  if(['town','capital','settlement'].includes(e.type))return 3
  if(isShoreBuilding(e.type)||e.type==='barracks'||e.type==='stable'||e.type==='archery'||e.type==='siege'||e.type==='temple'||e.type==='hospital'||e.type==='university')return 2
  if(e.type==='house'||e.type==='farm'||e.type==='granary')return 1.65
  return e.owner===-1?.8:.35
}

export const isWalker=e=>['priest','prophet','villager','soldier'].includes(e.type)

export const fieldMinimum=(store,revision)=>kernel.site_distance(
  footprint({type:'farm',housing:housingVersion('farm',revision)}),footprint(store),false)
export const fieldReach=(store,revision)=>kernel.plot_reach(store.housing===2,revision>=6)
export const hasFieldSpace=(entities,e,owner)=>e.type==='granary'&&e.owner===owner&&!e.buildLeft&&
  entities.filter(plot=>plot.granary===e.id).length<8

export const continentalAirfield=settings=>isGenerated(settings)&&(settings.mapSize===8||settings.mapSize===9)
export function runwayDimensions(aviation){
  return {length:kernel.runway_dimension(aviation,0),width:kernel.runway_dimension(aviation,1),
    center:kernel.runway_dimension(aviation,2)}
}

// Ground plans with circular collision can keep the facing as an optional
// integer. Airfields use their existing precise strip angle and shoreline
// buildings still align themselves with navigable water.
export const canTurnSite=kind=>!isShoreBuilding(kind)&&(isTown(kind)||Object.hasOwn(buildings,kind))
export const validSiteTurn=(turn,kind)=>turn===undefined||
  Number.isInteger(turn)&&turn>=1&&turn<24&&typeof kind==='string'&&kind!=='airfield'&&canTurnSite(kind)
export const siteYaw=(turn=0)=>(turn>12?turn-24:turn)*Math.PI/12

// The first pointer position fixes the hangar, the second points along
// local +X. A click keeps the original unrotated payload and replay hashes.
export function runwaySite(origin,end,turn=0){
  const {x,z}=origin,dx=end?.x-x,dz=end?.z-z
  if(!(Math.hypot(dx,dz)>.25))return turn?{x,z,runway:{version:1,yaw:siteYaw(turn)}}:{x,z}
  return {x,z,runway:{version:1,yaw:Math.atan2(-dz,dx)}}
}

export function validRunway(runway,kind,aviation){
  return runway===undefined||kind==='airfield'&&aviation>=2&&runway?.version===1&&
    Object.keys(runway).length===2&&Number.isFinite(runway.yaw)&&Math.abs(runway.yaw)<=Math.PI
}

const intersects=(field,point,r,aviation)=>kernel.runway_circle(point.x-field.x,point.z-field.z,field.runway?.yaw??0,r,aviation)

// Client calls this with its own view only. Server repeats the check with
// authoritative positions before reserving exits and charging the player.
export function checkSite(entities,owner,type,site,settings,chainStart=Infinity,aviation=1,wonderRevision=1,housingRevision=0){
  const {x,z,runway}=site
  const arena=arenaVersion(type,wonderRevision)
  const housing=housingVersion(type,housingRevision)
  if((arena||housing)&&!continentalAirfield(settings))return {error:'position'}
  if(aviation===4&&!continentalAirfield(settings)||!validRunway(runway,type,aviation))return {error:'position'}
  const yaw=runway?.yaw??0
  if(!Number.isFinite(x)||!Number.isFinite(z))return {error:'position'}
  if(isGenerated(settings)){
    if(arena||housing){
      worldSize(settings)
      const valid=housing===2?kernel.terrain_barracks:housing?kernel.terrain_house:kernel.terrain_arena
      if(!valid(x,z))return {error:'position'}
    }else if(isShoreBuilding(type)){
      if(!landing(settings,x,z))return {error:'shore'}
    }else if(!terrainSite(settings,x,z,footprint({type,owner})))return {error:'position'}
  }else if(isShoreBuilding(type)){
    if(!kernel.dock_site(x,z,hasRiver(settings)))return {error:'shore'}
  }else if(type==='airfield'){
    if(!kernel.airfield_site(x,z,hasRiver(settings)))return {error:'position'}
  }else if(!kernel.site_allowed(x,z,hasRiver(settings)))return {error:'position'}
  if(isWonder(type)&&!isGenerated(settings)&&(Math.abs(x)>46||Math.abs(z)>46||hasRiver(settings)&&Math.abs(z)<8))return {error:'position'}
  const strip=aviation>=2&&type==='airfield'
  if(strip){
    // terrainSite above already activated the correct room in WASM.
    if(!(isGenerated(settings)?kernel.terrain_runway(x,z,yaw,aviation):kernel.runway_land(x,z,yaw,hasRiver(settings))))
      return {error:'position'}
  }
  const radius=footprint({type,owner,arena,housing})
  const distance=e=>Math.hypot(e.x-x,e.z-z)
  let granary
  if(type==='farm'){
    granary=entities.find(e=>hasFieldSpace(entities,e,owner)&&distance(e)<=fieldReach(e,housingRevision))
    if(!granary)return {error:'granary'}
  }
  for(const e of entities){
    if(!e.hp||e.planned&&e.owner!==owner)continue
    // Neighbours within a single validated chain share masonry.
    if(type==='wall'&&e.type==='wall'&&e.id>=chainStart)continue
    const unit=isWalker(e)
    if(unit&&(type==='farm'||e.owner===owner))continue
    if(aviation>=2&&!unit){
      const other=e.type==='airfield'
      if(strip&&intersects(site,e,footprint(e),aviation)||
        other&&intersects(e,site,radius,aviation)||
        strip&&other&&kernel.runway_pair(e.x-x,e.z-z,yaw,e.runway?.yaw??0,aviation))return {error:'occupied'}
    }
    if(kernel.site_overlaps(e.x-x,e.z-z,radius,footprint(e),unit))return {error:'occupied'}
  }
  return {granary}
}

// A converted arch shares masonry with its two immediate neighbours.
// All other obstacles still count. Never relocate a unit for a conversion.
export const gateSite=(game,wall)=>gateStatus(game,wall)==='ready'
export function gateStatus(game,wall){
  if(!fortSupported(game.forts)||wall.type!=='wall'||!(wall.hp>0)||wall.planned||wall.buildLeft)return 'invalid'
  // Check terrain at the larger gate footprint before borrowing WASM memory.
  if(checkSite([],wall.owner,'gate',wall,game.settings).error)return 'terrain'
  const ptr=kernel.gate_buffer(game.entities.length)
  const rows=new Float64Array(kernel.memory.buffer,ptr,game.entities.length*4)
  let i=0
  for(const e of game.entities){
    if(e.id===wall.id||!e.hp||e.planned&&e.owner!==wall.owner)continue
    if(game.aviation>=2&&e.type==='airfield'&&intersects(e,wall,1.25,game.aviation))return 'occupied'
    const built=e.type==='wall'&&e.owner===wall.owner&&e.hp>0&&!e.planned&&!e.buildLeft
    rows[i++]=e.x-wall.x
    rows[i++]=e.z-wall.z
    rows[i++]=footprint(e)
    rows[i++]=built?2:isWalker(e)?1:0
  }
  const status=kernel.gate_site(game.forts,footprint({type:'gate'}),i/4)
  return ['ready','line','unit','occupied'][status]??'invalid'
}
