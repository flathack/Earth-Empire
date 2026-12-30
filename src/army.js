import {catalogue} from '../web/army.js'
import {kernel} from '../web/kernel.js'
import {attributes,levels,line,combatValue} from '../web/attributes.js'
import {lowWord,highWord,thirdWord,fourthWord} from '../web/civilizations.js'

function replace(entity,id){
  if(entity.cover&&entity.unit!==id)delete entity.cover
  entity.unit=id
}

export function equip(entity,unit,packed=0,player){
  const maxHp=combatValue(player,unit,packed,1,unit.hp)
  entity.hp=kernel.civic_health(entity.hp,entity.maxHp,maxHp)
  entity.maxHp=maxHp
  replace(entity,unit.id)
}

// Location tags in earth_sim::army. The carrier determines ownership for
// passengers. Never expose a rival's queue to the upgrading player's batch.
const sites=new Map([['barracks',1],['archery',2],['stable',3],['siege',4],['town',5],['capital',5]])

function apply(game,owner,source,packed,next){
  const profile=game.settings.profile,{byId}=catalogue(profile),player=game.players[owner]
  const targets=[],locations=[]
  function add(target,location){
    if(!byId.has(target.unit))return
    targets.push(target)
    locations.push(location)
  }
  for(const e of game.entities){
    if(e.owner!==owner||!e.hp)continue
    if(e.unit)add(e,0)
    for(const passenger of e.passengers??[])add(passenger,6)
    const site=sites.get(e.type)
    if(next&&site)for(const job of e.queue??[])if(job.kind==='soldier')add(job,site)
  }
  if(!targets.length)return
  const ptr=kernel.army_targets(targets.length)
  const data=new Float64Array(kernel.memory.buffer,ptr,targets.length*6)
  for(const [i,target] of targets.entries()){
    const unit=byId.get(target.unit)
    const offset=i*6
    data[offset]=unit.object
    data[offset+1]=byId.get(line(profile,unit)).object
    data[offset+2]=unit.hp
    data[offset+3]=target.hp??0
    data[offset+4]=target.maxHp??0
    data[offset+5]=locations[i]
  }
  const choice=player.civilization,mask=choice?.mask??0
  kernel.army_upgrade(byId.get(source)?.object??0,next?.object??0,next?.hp??0,!!next?.hero,
    next?.gear==='stone-launcher'||next?.gear==='field-gun',packed,choice?.version??0,player.insurance===1,
    lowWord(mask),highWord(mask),thirdWord(mask),fourthWord(mask))
  for(const [i,target] of targets.entries()){
    const offset=i*6,effect=data[offset]
    if(!effect)continue
    if(effect<=2){
      target.hp=data[offset+1]
      target.maxHp=data[offset+2]
      if(effect===2)replace(target,next.id)
    }else{
      if(effect===4)target.trainedAs??=target.unit
      target.unit=next.id
    }
  }
}

export function completeUpgrade(game,owner,id){
  const profile=game.settings.profile,unit=catalogue(profile).byId.get(id)
  const player=game.players[owner]
  player.upgrades.push(id)
  apply(game,owner,unit.previous,levels(profile,player,unit),unit)
}

export function finishImprovements(game){
  const profile=game.settings.profile
  for(const [owner,player] of game.players.entries()){
    if(!player.improvements||player.resigned)continue
    for(const [root,entry] of Object.entries(player.improvements)){
      if(!entry.left)continue
      const unit=catalogue(profile).byId.get(entry.unit)
      const result=kernel.improvement_tick(entry.left,unit.object,entry.levels,attributes.indexOf(entry.kind))
      if(result<0){
        entry.left=-result
        continue
      }
      entry.levels=result
      const health=entry.kind==='health'
      delete entry.left
      delete entry.kind
      delete entry.unit
      if(health)apply(game,owner,root,result)
    }
  }
}
