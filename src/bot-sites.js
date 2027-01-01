import {kernel} from '../web/kernel.js'
import {hasRefits} from '../web/cargo.js'
import {isDepot} from '../web/civic.js'
import {checkSite,footprint,housingVersion} from '../web/construction.js'
import {hasRiver,isGenerated,landSegment} from '../web/terrain-rules.js'
import {decide} from './planning.js'
import {visionAt} from './visibility.js'
import {availableWorker} from './workforce.js'

export const smallIslands=settings=>isGenerated(settings)&&settings.terrainKind===5
const point=e=>[e.x,e.z]
const depotRadius=view=>footprint({type:'settlement',owner:0,housing:housingVersion('settlement',view.housing)})
const dockRadius=footprint({type:'dock',owner:0})

// Use only the filtered snapshot. Recheck candidates in priority order with
// the same terrain and footprint rules used by player construction.
function open(view,owner,kind,x,z){
  return visionAt(view,x,z)==='2'&&!checkSite(view.entities,owner,kind,{x,z},view.settings,Infinity,view.aviation,view.wonders,view.housing).error
}

export function siteFor(town,view,reserved,dock,kind='barracks'){
  const generated=isGenerated(view.settings)
  const radius=footprint({type:kind,owner:town.owner,housing:housingVersion(kind,view.housing)})
  const sites=decide(kernel.camp_sites,{
    town:point(town),tick:view.tick??0,generated,river:hasRiver(view.settings),radius,depot_radius:depotRadius(view),
    reserved:reserved?point(reserved):null,dock:dock?point(dock):null,
    obstacles:view.entities.map(e=>({at:point(e),kind:e.type,neutral:e.owner<0,own:e.owner===town.owner}))
  })
  // Legacy scenarios use the original border and clearance checks in Rust.
  for(const [x,z] of sites)if(!generated||open(view,town.owner,kind,x,z))return {x,z}
}

// Preserve the exact trigonometric results of the existing host for land maps.
function bearings(town,mine){
  const bearing=Math.atan2(mine.z-town.z,mine.x-town.x)
  return [0,1,-1,2,-2,3,-3,4,-4].map(offset=>{
    const angle=bearing+offset*Math.PI/8
    return [mine.x+4.25*Math.cos(angle),mine.z+4.25*Math.sin(angle)]
  })
}

export function miningSite(view,town,workers,resources,own,visible,planning=false){
  const islands=smallIslands(view.settings),large=housingVersion('settlement',view.housing)===2
  const minerals=resources.filter(e=>['iron','gold','stone'].includes(e.type))
  const sites=decide(kernel.mining_sites,{
    town:point(town),tick:view.tick??0,depots:own.filter(e=>isDepot(e.type)).length,
    islands,river:hasRiver(view.settings),planning,refits:hasRefits(view.transport),
    enemies:visible.map(point),docks:own.filter(e=>e.type==='dock').map(point),
    dock_radius:dockRadius,depot_radius:depotRadius(view),
    mines:minerals.map(e=>({id:e.id,at:point(e),remaining:e.hp,bearings:islands||large?[]:bearings(town,e)})),
    workers:workers.filter(w=>w.order?.type==='gather').map(w=>({
      id:w.id,target:w.order.target,available:availableWorker(w)
    }))
  })
  for(const [index,worker,[x,z]] of sites){
    if(!open(view,town.owner,'settlement',x,z))continue
    if((islands||large)&&!landSegment(view.settings,minerals[index],{x,z}))continue
    return planning?{x,z}:{type:'build',ids:[worker],kind:'settlement',x,z}
  }
}
