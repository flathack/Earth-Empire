import {kernel} from './kernel.js'
import {validateTiers} from './progression.js'
import {roster} from './infantry.js'
import {roster as archers,archeryRange} from './archery.js'

export function canBuildRange(p){
  return !!p.upgrades && p.epoch>=archeryRange.from && p.epoch<=archeryRange.to
}

export const warrior={id:'gilgamesh',object:160,de:'Gilgamesch',en:'Gilgamesh',gear:'mace',hero:true,
  from:3,to:3,price:{food:kernel.warrior_food(),iron:kernel.warrior_iron()},ticks:kernel.warrior_ticks(),
  hp:1275,attack:41,range:0.6,interval:2}

export function canTrainWarrior(game,owner){
  if(game.heroes!==1||game.players[owner]?.epoch!==warrior.from)return false
  const taken=game.entities.some(e=>e.owner===owner&&e.hp&&(e.unit===warrior.id||
    e.queue?.some(job=>job.unit===warrior.id)||e.passengers?.some(u=>u.unit===warrior.id)))
  return !!kernel.warrior_available(game.heroes,game.players[owner].epoch,taken)
}

const catalogues=new Map()
export function catalogue(profile){
  if(!catalogues.has(profile)){
    const list=roster(profile)
    const range=archers(profile)
    const last=profile==='AoC'?15:14
    validateTiers(list,last)
    validateTiers(range,last)
    const all=[...list,...range,warrior]
    const byId=new Map(all.map(unit=>[unit.id,unit]))
    const successor=new Map(all.filter(u=>u.previous).map(u=>[u.previous,u]))
    catalogues.set(profile,{list,range,byId,successor})
  }
  return catalogues.get(profile)
}

export function startUpgrades(profile,epoch){
  return catalogue(profile).list.filter(u=>u.previous&&u.from<=epoch).map(u=>u.id)
}

// The player pays for each step of a line. Older troops retain their type
// when merely crossing an epoch boundary. A completed upgrade replaces them.
export function barracksOptions(profile,p){
  return productionOptions({profile},p,'barracks')
}

export function productionOptions({profile,startEpoch},p,site){
  const {list,range,byId,successor}=catalogue(profile)
  const units=site==='archery'?range:list
  const unlocked=new Set(p.upgrades)
  const train=[],upgrade=[]
  // Derive starting archery upgrades without modifying existing replay snapshots.
  if(site==='archery')for(const u of range)if(u.previous&&u.from<=startEpoch)unlocked.add(u.id)
  for(const u of units){
    const base=byId.get(u.previous)
    const action=kernel.troop_option(p.epoch,u.from,u.to,!u.previous||unlocked.has(u.id),
      !!u.upgrade&&!!base&&(!base.previous||unlocked.has(base.id)),unlocked.has(successor.get(u.id)?.id))
    if(action===1)train.push(u)
    if(action===2)upgrade.push(u)
  }
  return {train,upgrade}
}

const mainLine=['watchman','guardian','sentinel','marine','doughboy','grenadier','musketeer','arquebus',
  'halberdier','pikeman','phalanx','spearman','maceman','clubman']
export function defaultTroop(profile,p){
  const {train}=barracksOptions(profile,p)
  return mainLine.map(id=>train.find(u=>u.id===id)).find(Boolean)??train[0]
}
