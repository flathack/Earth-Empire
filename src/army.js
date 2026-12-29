import {catalogue} from '../web/army.js'
export function equip(entity,unit){
  // Preserve relative health and identity. Changing a model must not clear
  // a pending order or grant an extra attack.
  entity.hp=Math.max(1,Math.round(entity.hp*unit.hp/entity.maxHp))
  entity.maxHp=unit.hp
  entity.unit=unit.id
}

export function completeUpgrade(game,owner,id){
  const unit=catalogue(game.settings.profile).byId.get(id)
  game.players[owner].upgrades.push(id)
  for(const e of game.entities){
    if(e.owner!==owner||!e.hp)continue
    if(e.unit===unit.previous)equip(e,unit)
    for(const passenger of e.passengers??[])if(passenger.unit===unit.previous)equip(passenger,unit)
    if(e.type==='barracks'||e.type==='archery'){
      for(const entry of e.queue){
        if(entry.kind==='soldier'&&entry.unit===unit.previous)entry.unit=id
      }
    }
  }
}
