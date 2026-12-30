import {ferryLabels} from './ferry-labels.js'
import {frigateLabels} from './frigate-labels.js'
import {heroes} from './warriors.js'
export const hunterLabels=[
  ['Küsten-U-Boot','Coastal Submarine'],
  ['Jagd-U-Boot','Attack Submarine'],
  ['Tiefsee-Jagd-U-Boot','Deep-Sea Attack Submarine']
].map(([de,en],level)=>({id:'hunter-'+level,de,en}))

// Project the hull at completion without changing the order used for cancellation.
export function hunterQueue(queue,level){
  return queue?.map(job=>{
    if(job.kind==='hunterRefit')level++
    else if(job.kind!=='hunter')return job
    return {...job,unit:hunterLabels[level].id}
  })
}

const cavalryTiles=['horseman','spear-cavalry','war-elephant','cataphract','knight','royal-cuirassier','imperial-cuirassier','persian-cavalry','carabineer','dragoon']
const siegeTiles=['siege','ram','heavy-ram','siege-tower','heavy-siege-tower']
const gunTiles=['basilisk','serpentine','howitzer','paladin','culverin','bronze-cannon','bombard','artillery','colossus','at-57','at-120','thor','hercules']
const launcherTiles=['catapult','trebuchet','stone-thrower','ballista']
// Both rule sets share the same atlases. Resolve by ID, never by translated name.
export const portraits=[
  'town','capital','settlement','house','barracks','archery','temple',
  'farm','granary','hospital','university','dock','boat','transport',
  'babel','ishtar','zeus','alexandria','pharos','colosseum',
  'villager','priest','prophet','rock-thrower','clubman','sampson',
  'spearman','maceman','shortsword','phalanx','viking','barbarian',
  'longsword','pikeman','arquebus','musketeer','halberdier','hand-cannon',
  'sharpshooter','elite-guard','grenadier','partisan','trench-mortar','grenade-launcher',
  'machine-gun','doughboy','sniper','marine','flamethrower','bazooka',
  'heavy-mortar','stinger','sentinel','guardian','watchman','slinger',
  'bowman','javelin','composite-bow','pilum','crossbow','longbow',
  'chariot-archer','cavalry-archer','elephant-archer','wall','gate','tower',...heroes.map(w=>w.id),...siegeTiles,
  'stable',...cavalryTiles,...launcherTiles,...gunTiles,...frigateLabels.map(hull=>hull.id),...ferryLabels.slice(1).map(hull=>hull.id),'navalYard','airfield',...hunterLabels.map(hull=>hull.id)
]
export const columns=7,rows=Math.ceil(portraits.length/columns)
export function portrait(id){
  const i=portraits.indexOf(id)
  if(i<0)return null
  if(id==='stable')return "url('/build-art.svg') 100% center / 1200% 100% no-repeat"
  const rider=cavalryTiles.indexOf(id)
  if(rider>=0)return `url('/stable-art.svg') ${100*rider/(cavalryTiles.length-1)}% center / ${cavalryTiles.length*100}% 100% no-repeat`
  if(id==='airfield')return "url('/airfield.svg') center / contain no-repeat"
  if(id==='navalYard')return "url('/naval-yard.svg') center / contain no-repeat"
  if(id==='warRaft')return "url('/war-raft.svg') center / contain no-repeat"
  const hunter=hunterLabels.findIndex(hull=>hull.id===id)
  if(hunter>=0)return `url('/hunter-art.svg') ${hunter*50}% center / 300% 100% no-repeat`
  const ferry=ferryLabels.findIndex(hull=>hull.id===id)-1
  if(ferry>=0)return `url('/ferry-art.svg') ${ferry*25}% center / 500% 100% no-repeat`
  const frigate=frigateLabels.findIndex(hull=>hull.id===id)-1
  if(frigate>=0)return `url('/frigate-art.svg') ${100*frigate/9}% center / 1000% 100% no-repeat`
  if(id==='gilgamesh')return "url('/warrior.svg') center / contain no-repeat"
  const siege=siegeTiles.indexOf(id)
  if(siege>=0)return `url('/siege-art.svg') ${100*siege/(siegeTiles.length-1)}% center / ${siegeTiles.length*100}% 100% no-repeat`
  const launcher=launcherTiles.indexOf(id)
  if(launcher>=0)return `url('/launcher-art.svg') ${100*launcher/3}% center / 400% 100% no-repeat`
  const gun=gunTiles.indexOf(id)
  if(gun>=0)return `url('/gun-art.svg') ${100*gun/(gunTiles.length-1)}% center / ${gunTiles.length*100}% 100% no-repeat`
  const leader=i-portraits.indexOf('sargon')
  if(leader>=0)return `url('/strategists.svg') ${100*leader/12}% center / 1300% 100% no-repeat`
  const rank=i-portraits.indexOf('hannibal')
  if(rank>=0)return `url('/warrior-line.svg') ${100*rank/11}% center / 1200% 100% no-repeat`
  const atlas=portraits.indexOf('wall')
  if(i>=atlas)return `url('/fort-art.svg') ${(i-atlas)*50}% center / 300% 100% no-repeat`
  const atlasRows=Math.ceil(atlas/columns)
  return `url('/portraits.webp') ${100*(i%columns)/(columns-1)}% ${100*Math.floor(i/columns)/(atlasRows-1)}% / ${columns*100}% ${atlasRows*100}% no-repeat`
}

export function portraitId(entity){
  if(entity?.type==='soldier')return entity.unit??'spearman'
  if(entity?.type==='boat'&&entity.hunter)return hunterLabels[entity.hunterLevel??0].id
  if(entity?.type==='boat'&&entity.warRaft)return frigateLabels[entity.frigateLevel??0].id
  if(entity?.type==='boat'&&entity.transport)return ferryLabels[entity.ferryLevel??0].id
  return entity?.type
}
