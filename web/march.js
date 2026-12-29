import {layout} from './formations.js'

export function selectedFormation(units){
  const kind=units[0]?.formation
  return units.every(e=>e.formation===kind)?kind:'mixed'
}

// Headings are measured from +Z towards +X. When no direction is supplied,
// face away from the centroid of the group's previous waypoint or position.
export function marchSlots(units,x,z,heading,append,settings){
  const choice=selectedFormation(units)
  const kind=!choice||choice==='mixed'?'short':choice
  let dx=0,dz=0
  for(const e of units){
    const from=append&&e.order?.type==='move'?e.order.waypoints?.at(-1)??e.order:e
    dx+=x-from.x
    dz+=z-from.z
  }
  return layout(units.length,x,z,kind,heading??Math.atan2(dx,dz),settings)
}
