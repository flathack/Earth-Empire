import {roster} from './infantry.js'

const catalogues=new Map()
export function catalogue(profile){
  if(!catalogues.has(profile)){
    const list=roster(profile)
    const byId=new Map(list.map(unit=>[unit.id,unit]))
    const successor=new Map(list.filter(u=>u.previous).map(u=>[u.previous,u]))
    catalogues.set(profile,{list,byId,successor})
  }
  return catalogues.get(profile)
}

export function startUpgrades(profile,epoch){
  return catalogue(profile).list.filter(u=>u.previous&&u.from<=epoch).map(u=>u.id)
}

// The player pays for each step of a line. Older troops retain their type
// when merely crossing an epoch boundary. A completed upgrade replaces them.
export function barracksOptions(profile,p){
  const {list,successor}=catalogue(profile)
  const unlocked=new Set(p.upgrades)
  const train=[],upgrade=[]
  for(const u of list){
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
