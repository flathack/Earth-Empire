import {kernel} from './kernel.js'

export const stable={wood:kernel.stable_field(64,3),ticks:kernel.stable_field(64,4),hp:kernel.stable_field(64,5)}
const labels=[
  [136,'horseman','Reiter','Horseman'],
  [137,'spear-cavalry','Speerreiter','Spear Cavalry'],
  [13,'war-elephant','Kriegselefant','War Elephant'],
  [138,'cataphract','Kataphrakt','Cataphract'],
  [139,'knight','Ritter','Knight'],
  [236,'royal-cuirassier','Königlicher Kürassier','Royal Cuirassier'],
  [312,'imperial-cuirassier','Kaiserlicher Kürassier','Imperial Cuirassier'],
  [513,'persian-cavalry','Persische Kavallerie','Persian Cavalry',2],
  [311,'carabineer','Karabinier','Carabineer',2],
  [2,'dragoon','Dragoner','Dragoon',2]
]
export const cavalry=labels.map(([object,id,de,en,revision=1])=>{
  const field=i=>kernel.stable_field(object,i)
  const previous=labels.find(([key])=>key===field(10))?.[1]??null
  const cost=field(11)
  return {id,object,de,en,revision,gear:field(15)===3?'musket':object===13||field(15)===2?'spear':'sword',from:field(0),to:field(1),
    price:{food:field(2),gold:field(3)},ticks:field(4),hp:field(5),attack:field(6),
    range:field(7),interval:field(8),speed:field(9),population:field(12),previous,
    upgrade:previous?{price:{food:cost,gold:cost},ticks:field(16)}:null}
})
export const cavalryById=new Map(cavalry.map(u=>[u.id,u]))
