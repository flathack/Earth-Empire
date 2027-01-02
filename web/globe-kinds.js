import {wonders} from './wonders.js'

// Server kinds of the globe and the shared model and portrait types.
export const wonderKinds=Object.fromEntries(Object.keys(wonders).map(type=>[type[0].toUpperCase()+type.slice(1),type]))
export const siteTypes={TownCentre:'town',Granary:'granary',Farm:'farm',House:'house',Barracks:'barracks',Archery:'archery',
  Stable:'stable',Hospital:'hospital',University:'university',Temple:'temple',Workshop:'siege',...wonderKinds,Launchpad:'launchpad'}
export const unitKinds={Villager:'villager',Soldier:'soldier',Priest:'priest'}
export const mobile=row=>Object.hasOwn(unitKinds,row?.kind)
// Buildings that a priest can win over, once researched.
export const convertible=new Set(['Stable','Barracks','Archery','Workshop','House','University','Temple','Hospital'])
export const sitePortraits={...siteTypes,Launchpad:'airfield'}
