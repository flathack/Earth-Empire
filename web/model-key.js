export function boatTier(level){
  return Math.max(0,Math.min(4,Number.isInteger(level)?level:0))
}

// Scene node identity for entities whose model depends on a boat refit level.
export function modelLevel(entity){
  return entity?.type==='boat'&&!entity.transport?boatTier(entity.level):0
}

export function needsModelRebuild(old,entity,level=modelLevel(entity)){
  if(!old)return true
  const data=old.userData??{}
  return data.owner!==entity.owner||data.unit!==entity.unit||data.type!==entity.type||
    data.level!==level||(entity.type==='boat'&&!!data.transport!==!!entity.transport)
}

// A vanished visible boat can only be a wreck when its whole one-cell
// neighbourhood is still visible now; even two 0.4 m steps span less than a cell.
export function fullyVisible(vision,x,z,width){
  if(typeof vision!=='string'||vision.length!==10000||!Number.isFinite(x)||!Number.isFinite(z)||
    !Number.isFinite(width)||width<=0)return false
  const scale=100/width,col=Math.floor(x*scale+50),row=Math.floor(z*scale+50)
  if(col<1||col>98||row<1||row>98)return false
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)
    if(vision[(row+dz)*100+col+dx]!=='2')return false
  return true
}
