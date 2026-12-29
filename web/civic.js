// Occupancy thresholds from both editions. Rates are per mille, interpreted
// as marginal contributions within each building stage.
export const civic={
  settlement:{object:43,min:0,max:5,hp:2000,rate:50,next:'town'},
  town:{object:35,min:5,max:15,hp:4000,rate:25,next:'capital'},
  capital:{object:41,min:15,max:50,hp:5000,rate:15},
  granary:{object:52,min:0,max:8,hp:2000,rate:30},
}
export const isTown=type=>type==='town'||type==='capital'
export const isDepot=type=>type==='settlement'||isTown(type)
export const staffCount=site=>site.staff??civic[site.type].min
export function marginalBonus(site){
  const n=staffCount(site)
  if(site.type==='granary')return n*civic.granary.rate
  return Math.min(n,5)*civic.settlement.rate+
    Math.max(0,Math.min(n,15)-5)*civic.town.rate+Math.max(0,n-15)*civic.capital.rate
}
