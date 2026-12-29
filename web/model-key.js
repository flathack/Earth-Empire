// Scene node identity for entities whose model depends on a boat refit level.
export function modelLevel(entity){
  return entity?.type==='boat'&&!entity.transport&&Number.isInteger(entity.level)?entity.level:0
}

export function needsModelRebuild(old,entity){
  if(!old)return true
  const data=old.userData??{}
  return data.owner!==entity.owner||data.unit!==entity.unit||data.type!==entity.type||
    data.level!==modelLevel(entity)
}
