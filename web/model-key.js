import {boatPoint} from './terrain-rules.js'

export function boatTier(level){
  return Math.max(0,Math.min(4,Number.isInteger(level)?level:0))
}

// Scene node identity for entities with multiple building sizes or boat refits.
export function modelLevel(entity){
  if(entity?.type==='house'||entity?.type==='barracks')return entity.housing??0
  if(entity?.type==='colosseum')return entity.arena??0
  if(entity?.type==='boat'&&entity.hunter)return entity.hunterLevel??0
  if(entity?.type==='boat'&&entity.transport)return entity.ferryLevel??0
  if(entity?.warRaft)return entity.frigateLevel??0
  return entity?.type==='boat'?boatTier(entity.level):0
}

export function needsModelRebuild(old,entity,level=modelLevel(entity)){
  if(!old)return true
  const data=old.userData??{}
  return data.owner!==entity.owner||data.unit!==entity.unit||data.type!==entity.type||
    data.level!==level||(entity.type==='boat'&&(!!data.ocean!==!!entity.ocean||!!data.hunter!==!!entity.hunter||!!data.transport!==!!entity.transport||!!data.warRaft!==!!entity.warRaft))
}

// A vanished visible boat can only be a wreck when its whole one-cell
// neighbourhood is still visible now; even two 0.425 m steps span less than a cell.
export function fullyVisible(vision,x,z,width){
  if(typeof vision!=='string'||vision.length!==10000||!Number.isFinite(x)||!Number.isFinite(z)||
    !Number.isFinite(width)||width<=0)return false
  const scale=100/width,col=Math.floor(x*scale+50),row=Math.floor(z*scale+50)
  if(col<1||col>98||row<1||row>98)return false
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)
    if(vision[(row+dz)*100+col+dx]!=='2')return false
  return true
}

// Boarding happens only within 6 m of a transport. Sampling a slightly larger
// radius of the navigable surface conservatively suppresses death effects near
// water where a hidden transport could have picked the unit up.
export function nearWater(settings,x,z,radius=7.5){
  if(!settings||!Number.isFinite(x)||!Number.isFinite(z))return true
  const step=1.25
  for(let dz=-radius;dz<=radius;dz+=step)
    for(let dx=-radius;dx<=radius;dx+=step)
      if(dx*dx+dz*dz<=radius*radius&&boatPoint(settings,x+dx,z+dz))return true
  return false
}
