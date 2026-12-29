import {kernel} from '../web/kernel.js'

// The ford spans -5 < x < 5. The signed lane is the mover's fallback
// when both banks send traffic. A second coordinate can use the whole width.
export function assignLane(order,index,version,count) {
  order.lane=kernel.bridge_lane(index,order.z)
  if(version>=2){
    order.wideLane=kernel.bridge_wide_lane(index,count,version)
    const exit=kernel.bridge_exit(version,count,order.wideLane,order.x,order.z)
    if(exit!==7)order.laneExit=exit
  }
}

// Reconsider uncommitted approaches when a new crossing is ordered. Keep
// the line of a unit already entering the ford to avoid a lateral U-turn.
export function shareBridge(entities,version) {
  let direction=0
  for(const e of entities){
    if(!e.hp||!e.order?.lane)continue
    const side=Math.sign(e.order.lane)
    if(direction&&direction!==side){
      // When the second order arrives mid-crossing, a broad column
      // turning straight toward its destination can block the opposing
      // ramp. Route both queues past the ramp before they fan out.
      const crowded=version>=4&&entities.some(other=>other.hp&&
        other.order?.wideLane!==undefined&&kernel.bridge_committed(other.order.lane,other.z))
      for(const unit of entities){
        const a=unit.order
        if(crowded&&a?.lane)a.extendedExit=true
        if(a?.lane&&!kernel.bridge_committed(a.lane,unit.z)){
          delete a.wideLane
          delete a.laneExit
        }
      }
      break
    }
    direction=side
  }
}

export function crossingPoint(unit) {
  const {x,z,order}=unit
  const extended=!!order.extendedExit
  const lane=kernel.bridge_column(z,order.lane,order.wideLane??order.lane,extended)
  const target=kernel.bridge_target(x,z,order.lane,lane,order.z,order.laneExit??7,extended)
  return target===0?null:{x:lane,z:target}
}
