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
