import {roster} from './infantry.js'

import {roster as archers,archeryRange} from './archery.js'

// Keep mounted units out of production until mounts and chariots are supported.
export function canBuildRange(p){
  return !!p.upgrades && p.epoch>=archeryRange.from && p.epoch<=archeryRange.to
}

const catalogues=new Map()
export function catalogue(profile){
  if(!catalogues.has(profile)){
    const list=roster(profile)
    const foot=archers(profile).filter(u=>u.population===1)
    const all=[...list,...foot]
    const byId=new Map(all.map(unit=>[unit.id,unit]))
    const successor=new Map(all.filter(u=>u.previous).map(u=>[u.previous,u]))
    catalogues.set(profile,{list,foot,byId,successor})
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
  const {list,foot,successor}=catalogue(profile)
  const units=site==='archery'?foot:list
  const unlocked=new Set(p.upgrades)
  const train=[],upgrade=[]
  // Derive starting archery upgrades without modifying existing replay snapshots.
  if(site==='archery')for(const u of foot)if(u.previous&&u.from<=startEpoch)unlocked.add(u.id)
  for(const u of units){
    if(u.from>p.epoch || p.epoch>u.to)continue
    if(!u.previous||unlocked.has(u.id)){
      if(!unlocked.has(successor.get(u.id)?.id))train.push(u)
    }else if(u.upgrade){
      const base=catalogue(profile).byId.get(u.previous)
      if(base&&(!base.previous||unlocked.has(base.id)))upgrade.push(u)
    }
  }
  return {train,upgrade}
}

const mainLine=['watchman','guardian','sentinel','marine','doughboy','grenadier','musketeer','arquebus',
  'halberdier','pikeman','phalanx','spearman','maceman','clubman']
export function defaultTroop(profile,p){
  const {train}=barracksOptions(profile,p)
  return mainLine.map(id=>train.find(u=>u.id===id)).find(Boolean)??train[0]
}
