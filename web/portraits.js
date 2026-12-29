// One fixed atlas for both rule sets. Resolve by ID, never by translated name.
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
  'bowman','javelin','composite-bow','pilum','crossbow','longbow'
]
export const columns=7,rows=Math.ceil(portraits.length/columns)
export function portrait(id){
  const i=portraits.indexOf(id)
  if(i<0)return null
  return `url('/portraits.webp') ${100*(i%columns)/(columns-1)}% ${100*Math.floor(i/columns)/(rows-1)}% / ${columns*100}% ${rows*100}% no-repeat`
}

export function portraitId(entity){
  if(entity?.type==='soldier')return entity.unit??'spearman'
  if(entity?.type==='boat'&&entity.transport)return 'transport'
  return entity?.type
}
