import {cavalry} from './stable.js'
import {siegeFor} from './siege.js'
import {warriors,strategists} from './warriors.js'
import {kernel} from './kernel.js'
import {validateTiers} from './progression.js'
import {roster} from './infantry.js'
import {roster as archers,archeryRange} from './archery.js'

export function canBuildStable(p){
  return !!p.upgrades&&!!kernel.stable_available(1,p.epoch)
}

export function canBuildRange(p){
  return !!p.upgrades && p.epoch>=archeryRange.from && p.epoch<=archeryRange.to
}

const catalogues=new Map()
export function catalogue(profile){
  if(!catalogues.has(profile)){
    const list=roster(profile)
    const range=archers(profile)
    const last=profile==='AoC'?15:14
    validateTiers(list,last)
    validateTiers(range,last)
    const siege=siegeFor(5,profile)
    validateTiers(cavalry,last)
    const all=[...cavalry,...list,...range,...siege,...warriors.slice(0,last-2),...strategists.slice(0,last-2)]
    const byId=new Map(all.map(unit=>[unit.id,unit]))
    const successor=new Map(all.filter(u=>u.previous).map(u=>[u.previous,u]))
    catalogues.set(profile,{list,range,siege,cavalry,byId,successor})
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

export function productionOptions({profile,startEpoch},p,site,revision=site==='stable'?2:5){
  const {list,range,byId,successor}=catalogue(profile)
  const units=site==='stable'?cavalry.filter(u=>revision>=u.revision):site==='siege'?siegeFor(revision,profile):site==='archery'?range:list
  const unlocked=new Set(p.upgrades)
  const train=[],upgrade=[]
  // Derive starting archery upgrades without modifying existing replay snapshots.
  if(site==='stable'||site==='archery'||site==='siege')for(const u of units)if(u.previous&&u.from<=startEpoch)unlocked.add(u.id)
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
