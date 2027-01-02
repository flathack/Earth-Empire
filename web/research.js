import {fortResearch,fortRank} from './forts.js'
import {templeResearch} from './faith.js'
import {medicalResearch,spaceDockResearch} from './medicine.js'
import {validateTiers} from './progression.js'
import {modified} from './civilizations.js'
import {kernel} from './kernel.js'
// Cost and percent reduction of time per resource unit. Each chain is
// ordered by its prerequisite, independent of the selected starting age.
const lines={
  stone:[
    ['hafts',2,75,50,15,'Werkzeugschäfte','Hafts'],
    ['windlass',7,100,50,12,'Seilwinde','Windlass'],
    ['drills',10,125,75,10,'Bohrhämmer','Hammer drills'],
  ],
  wood:[
    ['research',3,100,100,15,'Handaxt','Hand axe'],
    ['saw',5,125,125,12,'Säge','Saw'],
    ['forestry',8,150,150,10,'Forstwirtschaft','Forestry'],
    ['logging',11,175,175,7,'Mechanisierte Holzernte','Mechanized logging'],
  ],
  farm:[
    ['irrigation',3,75,75,15,'Bewässerung','Irrigation'],
    ['plow',6,100,100,12,'Räderpflug','Wheeled plow'],
    ['enclosure',9,150,100,9,'Einhegung','Enclosure'],
    ['pesticides',12,175,125,6,'Pflanzenschutz','Pesticides'],
    ['hydroponics',14,200,175,5,'Hydrokultur','Hydroponics'],
  ],
  gold:[
    ['metal',4,150,100,15,'Metallverarbeitung','Metalworking'],
    ['amalgam',6,175,125,12,'Amalgamation','Amalgamation'],
    ['steam',9,200,150,9,'Dampfmaschine','Steam engine'],
    ['hydraulics',12,225,175,6,'Hydraulischer Abbau','Hydraulic mining'],
    ['atoms',14,250,200,5,'Atommanipulation','Atom manipulation'],
  ],
  iron:[
    ['chisel',4,150,100,15,'Gehärteter Meißel','Hardened chisel'],
    ['shafts',6,175,125,12,'Schachtbau','Shaft mining'],
    ['blasting',9,200,150,9,'Sprengtechnik','Mining explosives'],
    ['furnace',12,225,175,6,'Sauerstoffofen','Oxygen furnace'],
    ['core',14,250,200,6,'Kernbergbau','Core mining'],
  ],
}
export const technologies=Object.entries(lines).flatMap(([resource,rows])=>
  rows.map(([id,epoch,food,wood,percent,de,en],index)=>({
    id,epoch,price:{food,wood},resource,percent,de,en,
    requires:rows[index-1]?.[0],site:resource==='farm'?'granary':'town',
    ticks:resource==='farm'?60:80,
  })))
// Technology 69, effect 937 sets the tribute fee to 25 per 100.
technologies.push({id:'commercialLaw',epoch:5,price:{wood:100,iron:100},site:'university',
  de:'Handelsrecht',en:'Commercial Law',ticks:50,fee:kernel.tribute_fee(true)})
// Both profiles use group 8 for sight and the first two HP upgrades.
// Group 50 includes the same river structures and additional later types.
for(const [id,epoch,wood,iron,de,en,requires] of [
  ['oilLamp',3,100,50,'Öllampe','Oil Lamp'],
  ['lantern',6,100,75,'Blendlaterne','Bull’s-eye Lantern','oilLamp'],
  ['gasLamp',9,150,100,'Gaslampe','Gas Lamp','lantern'],
])technologies.push({id,epoch,price:{wood,iron},de,en,requires,site:'university',ticks:50,buildingSight:1})
for(const [id,epoch,wood,stone,de,en,requires] of [
  ['pulley',4,300,200,'Flaschenzug','Pulley'],
  ['concrete',8,325,225,'Beton','Concrete','pulley'],
  ['buildingCodes',12,350,250,'Bauvorschriften','Building Codes','concrete'],
])technologies.push({id,epoch,price:{wood,stone},de,en,requires,site:'university',ticks:80,buildingHp:50})
const foraging=[
  ['flintTools','Feuersteinmesser','Flint knives'],
  ['falconry','Falknerei','Falconry'],
  ['landCare','Landschaftspflege','Land stewardship'],
  ['habitatLaw','Naturschutzrecht','Conservation law'],
  ['selfSupply','Selbstversorgung','Self-sufficiency'],
]
for(const [i,[id,de,en]] of foraging.entries()){
  technologies.push({id,de,en,requires:foraging[i-1]?.[0],resource:'forage',site:'town',
    epoch:kernel.forage_epoch(i),price:{food:kernel.forage_food(i)},
    percent:kernel.forage_percent(i),ticks:kernel.forage_ticks()})
}
const dockResearch=[
  ['cofferdam','Fangdamm','Cofferdam'],
  ['dryDock','Trockendock','Dry dock'],
  ['divingGear','Tauchausrüstung','Diving gear'],
]
for(const [i,[id,de,en]] of dockResearch.entries()){
  const level=i+1,price={wood:kernel.shipyard_wood(level)}
  if(kernel.shipyard_gold(level))price.gold=kernel.shipyard_gold(level)
  if(kernel.shipyard_iron(level))price.iron=kernel.shipyard_iron(level)
  technologies.push({id,de,en,requires:dockResearch[i-1]?.[0],site:'university',price,
    epoch:kernel.shipyard_epoch(level),ticks:kernel.shipyard_ticks(),dockRepair:kernel.shipyard_rate(level)})
}
export function dockLevel(player){
  return 1+dockResearch.findLastIndex(([id])=>player.tech?.includes(id))
}
const wards=[
  ['philosophy','Philosophie','Philosophy'],
  ['lawSchools','Rechtsschulen','Law schools'],
  ['scientificMethod','Wissenschaftliche Methode','Scientific method'],
  ['civilLiberty','Bürgerfreiheit','Civil liberty'],
  ['digitalLibrary','Digitale Bibliothek','Digital library'],
]
for(const [i,[id,de,en]] of wards.entries()){
  const level=i+1
  technologies.push({id,de,en,requires:wards[i-1]?.[0],site:'university',
    price:{wood:kernel.ward_wood(level),iron:kernel.ward_iron(level)},epoch:kernel.ward_epoch(level),
    ticks:kernel.ward_ticks(),universityWard:kernel.ward_radius(level)})
}
export function wardLevel(player){
  return 1+wards.findLastIndex(([id])=>player.tech?.includes(id))
}
export function protectedByUniversity(game,target){
  if(!game.ward||target.hp<=0||target.owner<0)return false
  const level=wardLevel(game.players[target.owner])
  return game.entities.some(site=>site.type==='university'&&site.owner===target.owner&&
    site.hp>0&&!site.buildLeft&&kernel.ward_covers(level,site.x-target.x,site.z-target.z))
}
technologies.push(...medicalResearch,...templeResearch,...spaceDockResearch,...fortResearch)
export function enabled(game,tech){
  if(tech.fortRank)return game.forts===4&&!!kernel.fort_upgrade_field(game.settings?.profile==='AoC',tech.fortRank,0)
  if(tech.site==='temple')return !!kernel.faith_enabled(game.faith??0,game.settings?.profile==='AoC',tech.epoch)
  if(tech.spaceDockRepair)return game.medicine===1&&
    !!kernel.space_dock_repair_enabled(game.settings?.profile==='AoC',tech.epoch)
  if(tech.site==='hospital')return game.medicine===1
  if(tech.universityWard)return game.ward===1
  if(tech.dockRepair)return game.shipyard===1
  if(tech.resource==='forage')return game.foraging===1
  return true
}
validateTiers(technologies.filter(t=>t.epoch<=14),14)
validateTiers(technologies,15)
export const techById=new Map(technologies.map(tech=>[tech.id,tech]))
export function appliesToPlayer(player,tech){
  return !tech.priestHp||!!kernel.priest_hp_stage(player?.emissaries??0,tech.priestHp)
}
export function available(player,tech){
  if(!appliesToPlayer(player,tech))return false
  if(tech.fortRank)return kernel.fort_upgrade_next(player.epoch===15,player.epoch,fortRank(player))===tech.fortRank
  return !!kernel.research_open(player.epoch,tech.epoch,player.tech.includes(tech.id),
    !tech.requires||player.tech.includes(tech.requires))
}
export function harvestCost(player,source,pace){
  let cost=kernel.gather_interval(pace===2)
  if(!player.tech)return source==='tree'&&player.researched?kernel.harvest_upgrade(cost,15):cost
  const resource=source==='tree'?'wood':source==='berries'||source==='carcass'?'forage':source
  for(const id of player.tech){
    const tech=techById.get(id)
    if(tech.resource===resource)cost=kernel.harvest_upgrade(cost,tech.percent)
  }
  return modified(player,resource,cost)
}
