// The ford spans -5 < x < 5. The signed lane is the mover's fallback
// when both banks send traffic. A second coordinate can use the whole width.
export function assignLane(order,index,version,count) {
  order.lane=Math.sign(order.z)*(.6+.96*(index%5))
  if(version===2)order.wideLane=.96*(index%10-4.5)
  if(version>=3){
    // Retain formation columns instead of sending every fifth unit across
    // its neighbours. The half-unit margins keep centres away from the edge.
    const columns=Math.ceil(Math.sqrt(count))
    const gap=Math.min(1.25,9/(columns-1))
    order.wideLane=gap*(index%columns-(columns-1)/2)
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
        other.order?.wideLane!==undefined&&Math.sign(other.order.lane)*other.z>=-4.65)
      for(const unit of entities){
        const a=unit.order
        if(crowded&&a?.lane)a.extendedExit=true
        if(a?.lane&&Math.sign(a.lane)*unit.z< -4.65)delete a.wideLane
      }
      break
    }
    direction=side
  }
}

export function crossingPoint(unit) {
  const {x,z,order}=unit
  const side=Math.sign(order.lane)
  const exit=order.extendedExit?Math.min(12,Math.abs(order.z)):7
  if(z*side>=exit-.15)return null
  // Keep the entry line to the midpoint, then merge onto the outbound
  // half. Reservations still enforce clearance at every step.
  const lane=order.extendedExit&&z*side>0?order.lane:order.wideLane??order.lane
  const entering=z*side< -4.65&&Math.abs(x-lane)>.65
  return {x:lane,z:side*(entering?-5:exit)}
}
