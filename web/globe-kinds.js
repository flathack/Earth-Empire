import {wonders} from './wonders.js'

// Server kinds of the globe and the shared model and portrait types.
export const wonderKinds=Object.fromEntries(Object.keys(wonders).map(type=>[type[0].toUpperCase()+type.slice(1),type]))
export const siteTypes={TownCentre:'town',Granary:'granary',Farm:'farm',House:'house',Barracks:'barracks',Archery:'archery',
  Stable:'stable',Hospital:'hospital',University:'university',Temple:'temple',Workshop:'siege',...wonderKinds,Launchpad:'launchpad'}
export const unitKinds={Villager:'villager',Soldier:'soldier',Priest:'priest',Prophet:'prophet'}
export const mobile=row=>Object.hasOwn(unitKinds,row?.kind)
// Buildings that a priest can win over, once researched.
export const convertible=new Set(['Stable','Barracks','Archery','Workshop','House','University','Temple','Hospital'])
export const sitePortraits={...siteTypes,Launchpad:'airfield'}
// Calamities of the prophet: symbol, binding, row in the shared table, ring.
export const spells={
  Firestorm:{art:'storm',index:0,color:0xff532e,de:'Feuersturm',en:'Firestorm'},
  Earthquake:{art:'quake',index:1,color:0xf6965a,de:'Erdbeben',en:'Earthquake'},
  Volcano:{art:'volcano',index:3,color:0xff7834,de:'Vulkan',en:'Volcano'},
  Malaria:{art:'malaria',index:4,color:0xffe249,de:'Malaria',en:'Malaria'},
  Plague:{art:'plague',index:5,color:0xf193ff,de:'Pest',en:'Plague'}
}
