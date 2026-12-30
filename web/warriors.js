import {kernel} from './kernel.js'

// Historical names through epoch X, original characters for the later tiers.
const names=[
  ['gilgamesh','mace','Gilgamesch','Gilgamesh'],
  ['hannibal','sword','Hannibal'],
  ['caesar','sword','Julius Cäsar','Julius Caesar'],
  ['lionheart','sword','Richard Löwenherz','Richard the Lionheart'],
  ['henry-v','halberd','Heinrich V.','Henry V'],
  ['cromwell','sword','Oliver Cromwell'],
  ['napoleon','musket','Napoleon'],
  ['richthofen','rifle','Manfred von Richthofen'],
  ['voss','rifle','Mara Voss'],
  ['okafor','rifle','Emeka Okafor'],
  ['arai','laser','Jun Arai'],
  ['arai-augmented','laser','Jun Arai II'],
  ['sato','laser','Kei Sato']
]
export const warriors=names.map(([id,gear,de,en=de],i)=>{
  const from=i+3
  return {id,gear,de,en,hero:true,from,object:kernel.warrior_object(from),
    price:{food:kernel.warrior_food(from),iron:kernel.warrior_iron(from)},
    ticks:kernel.warrior_ticks(from),hp:kernel.warrior_hp(from),attack:kernel.warrior_attack(from),
    range:kernel.warrior_reach(from),interval:2,previous:names[i-1]?.[0],
    upgrade:i?{price:{gold:kernel.warrior_gold(from)},ticks:kernel.warrior_upgrade_ticks()}:null}
})
const byId=new Map(warriors.map(w=>[w.id,w]))
export const isWarrior=id=>byId.has(id)

export function warriorRank(game,owner){
  const player=game.players?.[owner]
  if(!game.settings||!game.heroes||!player||!Array.isArray(player.upgrades))return 0
  let mask=0
  for(const id of player.upgrades){
    const w=byId.get(id)
    if(!w)continue
    const bit=1<<w.from
    if(mask&bit)return 0
    mask|=bit
  }
  return kernel.warrior_rank(game.heroes,game.settings.profile==='AoC',game.settings.startEpoch,player.epoch,mask)
}

export function nextWarrior(game,owner){
  const rank=warriorRank(game,owner)
  if(rank)return warriors[kernel.warrior_next(game.heroes,rank,game.players[owner].epoch,game.settings.profile==='AoC')-3]
}

export function canTrainWarrior(game,owner){
  if(!warriorRank(game,owner))return false
  const taken=game.entities.some(e=>e.owner===owner&&e.hp&&(isWarrior(e.unit)||
    e.queue?.some(job=>job.kind==='soldier'&&isWarrior(job.unit))||e.passengers?.some(u=>isWarrior(u.unit))))
  return !!kernel.warrior_available(game.heroes,game.players[owner].epoch,taken)
}
