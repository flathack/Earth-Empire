import {catalogue} from '../web/army.js'
import {kernel} from '../web/kernel.js'
import {attributes,levels,line,combatValue} from '../web/attributes.js'

export function equip(entity,unit,packed=0,player){
  const maxHp=combatValue(player,unit,packed,1,unit.hp)
  // Preserve relative health and identity. Changing a model must not clear
  // a pending order or grant an extra attack.
  entity.hp=Math.max(1,Math.round(entity.hp*maxHp/entity.maxHp))
  entity.maxHp=maxHp
  if(entity.cover&&entity.unit!==unit.id)delete entity.cover
  entity.unit=unit.id
}

export function completeUpgrade(game,owner,id){
  const unit=catalogue(game.settings.profile).byId.get(id)
  const packed=levels(game.settings.profile,game.players[owner],unit)
  const version=game.players[owner].civilization?.version
  game.players[owner].upgrades.push(id)
  for(const e of game.entities){
    if(e.owner!==owner||!e.hp)continue
    if(e.unit===unit.previous)equip(e,unit,packed,game.players[owner])
    for(const passenger of e.passengers??[])if(passenger.unit===unit.previous)equip(passenger,unit,packed,game.players[owner])
    if(e.type==='stable'||e.type==='barracks'||e.type==='archery'||e.type==='siege'||unit.hero&&(e.type==='town'||e.type==='capital')){
      for(const entry of e.queue){
        if(entry.kind==='soldier'&&entry.unit===unit.previous){
          if(game.players[owner].insurance===1||e.type==='stable'||unit.hero||unit.gear==='stone-launcher'||unit.gear==='field-gun'||
            e.type==='archery'&&version>=3||e.type==='barracks'&&version>=8)entry.trainedAs??=entry.unit
          entry.unit=id
        }
      }
    }
  }
}

export function finishImprovements(game){
  const profile=game.settings.profile
  for(const [owner,player] of game.players.entries()){
    if(!player.improvements||player.resigned)continue
    for(const [root,entry] of Object.entries(player.improvements)){
      if(!entry.left||--entry.left)continue
      const {byId}=catalogue(profile)
      const unit=byId.get(entry.unit)
      entry.levels=kernel.attribute_next(unit.object,entry.levels,attributes.indexOf(entry.kind))
      const health=entry.kind==='health'
      delete entry.left
      delete entry.kind
      delete entry.unit
      if(!health)continue
      function update(e){
        const type=byId.get(e.unit)
        if(type&&e.hp>0&&line(profile,type)===root)equip(e,type,entry.levels,player)
      }
      for(const e of game.entities){
        if(e.owner!==owner||!e.hp)continue
        update(e)
        for(const passenger of e.passengers??[])update(passenger)
      }
    }
  }
}
