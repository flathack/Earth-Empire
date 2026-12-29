import {isTown} from './civic.js'
import {kernel} from './kernel.js'
import {hasRiver,isGenerated,terrainSite,landing} from './terrain-rules.js'
import {archeryRange} from './archery.js'
import {wonders,isWonder} from './wonders.js'
import {forts,fortLatest,isFort,fortSpec,fortRefund,fortCosts} from './forts.js'
export const buildings={
  ...forts,
  ...Object.fromEntries(Object.entries(wonders).map(([kind,[,metal]])=>
    [kind,{wood:500,stone:500,[metal]:500,ticks:1800,hp:3500}])),
  dock:{wood:kernel.dock_wood(),ticks:kernel.dock_ticks(),hp:kernel.dock_hp()},
  house:{wood:50,stone:40,ticks:70,hp:500},
  settlement:{wood:100,ticks:90},
  barracks:{wood:225,ticks:90},
  archery:{wood:archeryRange.price.wood,ticks:archeryRange.ticks},
  farm:{wood:50,ticks:60},
  temple:{wood:225,stone:50,ticks:200,hp:1000},
  hospital:{wood:250,stone:100,ticks:220,hp:1000},
  university:{wood:175,stone:50,ticks:110,hp:1000},
  granary:{wood:125,ticks:60}
}

export const buildingCosts=Object.fromEntries(Object.entries(buildings).map(([type,{ticks,hp,...price}])=>
  [type,price]))

export function repairCosts(type,revision){
  return isFort(type)?fortCosts(type,revision):buildingCosts[isTown(type)?'settlement':type]
}

export function repairEstimate(site,workers,player,revision){
  const costs=repairCosts(site.type,revision)
  if(!costs||!workers||site.buildLeft||!site.hp||site.hp>=site.maxHp)return []
  return Object.entries(costs).map(([key,cost])=>{
    const ptr=kernel.repair_estimate(site.maxHp,site.maxHp-site.hp,workers,cost)
    const [,required,charge]=new Float64Array(kernel.memory.buffer,ptr,3)
    return {key,required,charge,shortfall:Math.max(0,required-player[key])}
  })
}

// Until verified in a live match, round down the unused share per resource.
export function refund(site,resource='wood',revision=fortLatest){
  if(isFort(site.type)){
    const spec=fortSpec(site.type,revision)
    return spec?fortRefund(site.type,spec[resource]??0,site.buildLeft,site.buildTotal,revision):0
  }
  return kernel.building_refund(buildingCosts[site.type][resource],site.buildLeft,site.buildTotal)
}

export function footprint(e){
  if(e.type==='wall')return .7
  if(e.type==='gate'||e.type==='tower')return 1.25
  if(isWonder(e.type))return 4
  if(['town','capital','settlement'].includes(e.type))return 3
  if(e.type==='dock'||e.type==='barracks'||e.type==='archery'||e.type==='temple'||e.type==='hospital'||e.type==='university')return 2
  if(e.type==='house'||e.type==='farm'||e.type==='granary')return 1.65
  return e.owner===-1?.8:.35
}

// Client calls this with its own view only. Server repeats the check with
// authoritative positions before reserving exits and charging the player.
export function checkSite(entities,owner,type,{x,z},settings,chainStart=Infinity){
  if(!Number.isFinite(x)||!Number.isFinite(z))return {error:'position'}
  if(isGenerated(settings)){
    if(type==='dock'){
      if(!landing(settings,x,z))return {error:'shore'}
    }else if(!terrainSite(settings,x,z,footprint({type,owner})))return {error:'position'}
  }else if(type==='dock'){
    if(!kernel.dock_site(x,z,hasRiver(settings)))return {error:'shore'}
  }else if(!kernel.site_allowed(x,z,hasRiver(settings)))return {error:'position'}
  if(isWonder(type)&&!isGenerated(settings)&&(Math.abs(x)>46||Math.abs(z)>46||hasRiver(settings)&&Math.abs(z)<8))return {error:'position'}
  const radius=footprint({type,owner})
  const distance=e=>Math.hypot(e.x-x,e.z-z)
  let granary
  if(type==='farm'){
    granary=entities.find(e=>e.type==='granary'&&e.owner===owner&&!e.buildLeft&&
      distance(e)<=6&&entities.filter(plot=>plot.granary===e.id).length<8)
    if(!granary)return {error:'granary'}
  }
  for(const e of entities){
    if(!e.hp||e.planned&&e.owner!==owner)continue
    // Neighbours within a single validated chain share masonry.
    if(type==='wall'&&e.type==='wall'&&e.id>=chainStart)continue
    const unit=['priest','prophet','villager','soldier'].includes(e.type)
    if(unit&&(type==='farm'||e.owner===owner))continue
    if(kernel.site_overlaps(e.x-x,e.z-z,radius,footprint(e),unit))return {error:'occupied'}
  }
  return {granary}
}

// A converted arch shares masonry with its two immediate neighbours.
// All other obstacles still count. Never relocate a unit for a conversion.
export function gateSite(game,wall){
  const built=e=>e.type==='wall'&&e.owner===wall.owner&&e.hp>0&&!e.planned&&!e.buildLeft
  if(![3,4].includes(game.forts)||!built(wall))return false
  const nearby=game.entities.filter(e=>e.id!==wall.id&&built(e)&&
    Math.hypot(e.x-wall.x,e.z-wall.z)<=4.00001)
  if(nearby.length<4)return false
  for(const axis of nearby){
    const dx=axis.x-wall.x,dz=axis.z-wall.z
    let mask=0
    const joints=new Set([wall.id])
    for(const other of nearby){
      const slot=kernel.gate_slot(game.forts,dx,dz,other.x-wall.x,other.z-wall.z)
      if(slot&mask)return false
      mask|=slot
      if(slot===2||slot===4)joints.add(other.id)
    }
    if(mask!==15)continue
    const obstacles=game.entities.filter(e=>!joints.has(e.id))
    if(obstacles.some(e=>e.hp&&e.owner===wall.owner&&
      ['villager','soldier','priest','prophet'].includes(e.type)&&
      kernel.site_overlaps(e.x-wall.x,e.z-wall.z,footprint({type:'gate'}),footprint(e),true)))return false
    return !checkSite(obstacles,wall.owner,'gate',wall,game.settings).error
  }
  return false
}
