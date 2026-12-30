import {mutual} from "./diplomacy.js"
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
const leaders=[
  ['sargon','Sargon von Akkad','Sargon of Akkad'],
  ['alexander','Alexander der Große','Alexander the Great'],
  ['charlemagne','Karl der Große','Charlemagne'],
  ['william','Wilhelm der Eroberer','William the Conqueror'],
  ['isabella','Isabella I.','Isabella I'],
  ['elizabeth','Elisabeth I.','Elizabeth I'],
  ['bismarck','Otto von Bismarck'],
  ['brandt','Clara Brandt'],['moreau','Léon Moreau'],['keller','Sofia Keller'],
  ['nasir','Amir Nasir'],['ito','Hana Ito'],['vela','Inés Vela']
]
export const strategists=leaders.map(([id,de,en=de],i)=>{
  const from=i+3,stat=field=>kernel.strategist_stat(from,field)
  return {id,de,en,from,hero:true,strategist:true,gear:warriors[i].gear,
    object:stat(0),hp:stat(1),attack:stat(2),shock:stat(3),pierce:stat(4),
    price:{food:stat(5),gold:stat(6)},ticks:stat(7),range:stat(8)/10,interval:2,
    previous:leaders[i-1]?.[0],upgrade:i?{price:{gold:stat(9)},ticks:kernel.warrior_upgrade_ticks()}:null}
})
export const heroes=[...warriors,...strategists]
const byId=new Map(heroes.map(w=>[w.id,w]))
export const isHero=id=>byId.has(id)
export const isStrategist=id=>!!byId.get(id)?.strategist
export const isWarrior=id=>isHero(id)&&!isStrategist(id)

export function warriorRank(game,owner,line=warriors){
  if(line===strategists&&![3,4,5].includes(game.heroes))return 0
  const player=game.players?.[owner]
  if(!game.settings||!game.heroes||!player||!Array.isArray(player.upgrades))return 0
  let mask=0
  for(const id of player.upgrades){
    const w=byId.get(id)
    if(!w||!line.includes(w))continue
    const bit=1<<w.from
    if(mask&bit)return 0
    mask|=bit
  }
  return kernel.warrior_rank(game.heroes,game.settings.profile==='AoC',game.settings.startEpoch,player.epoch,mask)
}

export function nextWarrior(game,owner,line=warriors){
  const rank=warriorRank(game,owner,line)
  if(rank)return line[kernel.warrior_next(game.heroes,rank,game.players[owner].epoch,game.settings.profile==='AoC')-3]
}

export function canTrainWarrior(game,owner){
  if(!warriorRank(game,owner))return false
  const taken=game.entities.some(e=>e.owner===owner&&e.hp&&(isHero(e.unit)||
    e.queue?.some(job=>job.kind==='soldier'&&isHero(job.unit))||e.passengers?.some(u=>isHero(u.unit))))
  return !!kernel.warrior_available(game.heroes,game.players[owner].epoch,taken)
}

export const patients=new Set(['soldier','villager','dog','priest','prophet'])
export function healingState(game,hero,target){
  if(!hero?.hp||!target||target.remembered||target.owner<0||target.id===hero.id)return 0
  return kernel.strategist_order(game.heroes,isStrategist(hero.unit)&&patients.has(target.type),
    mutual(game,hero.owner,target.owner),target.hp,target.maxHp,target.x-hero.x,target.z-hero.z)
}
