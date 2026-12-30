export const epochModelTypes=new Set(['wall','gate','tower','house','temple','hospital','university','farm','granary','town','barracks','archery','stable','siege','settlement','capital','dock','navalYard','airfield','boat','babel','ishtar','zeus','alexandria','pharos','colosseum','villager','soldier','priest','prophet'])
export const EPOCH_STYLES=4

export function epochStyle(epoch){
  const value=Number.isFinite(epoch)?Math.floor(epoch):3
  return value<=5?0:value<=8?1:value<=11?2:3
}
