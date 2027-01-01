import {kernel} from './kernel.js'

// Keep the legacy command IDs, key order and optional fields for saves/replays.
export function troopRoster(labels, expansion, showPopulation) {
  const ids = new Map(labels.map(([object,id])=>[object,id]))
  return labels.flatMap(([object,id,de,en,gear])=>{
    const field = index=>kernel.troop_field(object,expansion,index)
    const from = field(0)
    if (!from) return []
    const price = start=>Object.fromEntries(['food','wood','gold','iron']
      .map((key,i)=>[key,field(start+i)]).filter(([,amount])=>amount))
    const previous = field(8) ? ids.get(field(8)) : null
    if (previous===undefined) throw new RangeError('missing predecessor for '+id)
    return [{id,object,de,en,gear,from,to:field(1),price:price(10),ticks:field(2),
      hp:field(3),attack:field(4),range:field(5),interval:field(6),previous,
      ...(showPopulation ? {population:field(7)} : {}),
      upgrade:previous ? {price:price(14),ticks:field(9)} : null}]
  })
}
