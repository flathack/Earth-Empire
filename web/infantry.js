// Standard barracks roster. Dates are inclusive, one-based scenario epochs.
// Range and attack interval are raw combat-table values. Production and
// upgrades use the river scenario's fivefold clock at 10 simulation ticks/s.
const iron = (food, iron=food) => ({food,iron})
const gold = (food, gold=food) => ({food,gold})
function unit(id, object, de, en, gear, from, to, price, ticks, hp, attack, range, interval,
              previous=null, upgradePrice, upgradeTicks) {
  return {id, object, de, en, gear, from, to, price, ticks, hp, attack, range, interval, previous,
    upgrade: previous ? {price:upgradePrice,ticks:upgradeTicks} : null}
}

export const infantry = [
  unit('rock-thrower',170,'Steinwerfer','Rock Thrower','stone',1,1,gold(30),76,75,5,2,2),
  unit('clubman',20,'Keulenkämpfer','Clubman','club',1,6,iron(30),64,135,8,0.5,2),
  unit('sampson',262,'Sampson','Sampson','log',2,2,{wood:65,gold:65},80,105,60,1.3,4),
  unit('spearman',24,'Speerträger','Spearman','spear',2,8,iron(30),64,85,15,0.5,2),
  unit('maceman',21,'Streitkolbenkämpfer','Maceman','mace',3,6,iron(30),64,150,13,0.5,2,
    'clubman',iron(40),80),
  unit('shortsword',22,'Kurzschwertkämpfer','Short Swordsman','sword',4,6,iron(30),64,215,15,0.5,2,
    'maceman',iron(55),80),
  unit('phalanx',25,'Phalanx','Phalanx','spear',4,8,iron(30),64,155,24,0.5,2,
    'spearman',iron(55),80),
  unit('viking',677,'Wikinger','Viking','axe',5,5,iron(35),80,160,10,0.5,2),
  // Both installed editions and the patch notes supersede the printed 250 HP.
  unit('barbarian',678,'Barbar','Barbarian','axe',5,5,iron(35),80,325,16,0.5,2),
  unit('longsword',23,'Langschwertkämpfer','Long Swordsman','sword',6,6,iron(30),64,400,29,0.5,2,
    'shortsword',iron(80),80),
  unit('pikeman',26,'Pikenier','Pikeman','pike',6,8,iron(30),64,240,40,0.5,2,
    'phalanx',iron(80),80),
  unit('arquebus',28,'Arkebusier','Arquebusier','musket',7,14,iron(40),80,270,44,5,5),
  unit('musketeer',29,'Musketier','Musketeer','musket',8,14,iron(40),80,325,44,5,4,
    'arquebus',iron(70),120),
  unit('halberdier',368,'Hellebardier','Halberdier','halberd',8,8,iron(30),50,350,40,0.5,2,
    'pikeman',iron(105),80),
  unit('hand-cannon',676,'Handkanonier','Hand Cannoneer','cannon',8,14,gold(50,40),80,350,65,8,8),
  unit('sharpshooter',673,'Präzisionsschütze','Sharpshooter','musket',8,11,gold(150),200,315,50,8,12),
  // Both installed tech trees assign epoch VIII despite the manual's IX.
  unit('elite-guard',512,'Elitegarde','Elite Guard','musket',8,8,iron(85,80),110,350,35,5,1.5),
  unit('grenadier',30,'Grenadier','Grenadier','musket',9,14,iron(40),80,390,44,6,3,
    'musketeer',iron(80),120),
  unit('partisan',679,'Partisan','Partisan','rifle',9,9,iron(40),80,325,20,6,3),
  unit('trench-mortar',152,'Grabenmörser','Trench Mortar','mortar',10,14,gold(45,35),80,375,90,10,8,
    'hand-cannon',gold(85),120),
  unit('grenade-launcher',657,'Granatwerfer','Grenade Launcher','launcher',10,12,gold(55,40),50,525,16,6,4),
  unit('machine-gun',121,'MG-Schütze','Machine Gunner','machinegun',10,11,gold(95,85),116,400,16,6,1),
  unit('doughboy',204,'Frontsoldat','Doughboy','rifle',10,14,iron(40),80,370,44,6,2,
    'grenadier',iron(80),120),
  unit('sniper',674,'Scharfschütze','Sniper','rifle',10,11,gold(150),200,405,60,9,12,
    'sharpshooter',gold(110),200),
  unit('marine',31,'Marineinfanterist','Marine','rifle',11,14,iron(40),80,470,52,6,2,
    'doughboy',iron(95),120),
  unit('flamethrower',149,'Flammenwerfer','Flamethrower','flame',11,11,gold(80,65),80,430,25,3,2),
  unit('bazooka',92,'Bazookaschütze','Bazooka','launcher',11,11,gold(55,40),50,625,20,7,4,
    'grenade-launcher',gold(90),140),
  unit('heavy-mortar',219,'Schwerer Mörser','Heavy Mortar','mortar',12,14,gold(45,35),80,425,120,11,8,
    'trench-mortar',gold(100),120),
  unit('stinger',19,'Stinger-Schütze','Stinger Soldier','launcher',12,14,gold(60,50),64,265,55,6,4),
  unit('sentinel',150,'Wachposten','Sentinel','laser',13,14,iron(40),80,600,62,6,2,
    'marine',iron(170),120),
  unit('guardian',151,'Wächter','Guardian','laser',14,14,iron(40),80,800,74,6,2,
    'sentinel',iron(125),120),
]

const expansion = [
  ...infantry.map(row=>row.to===14 ? {...row,to:15} : row),
  unit('watchman',788,'Wachmann','Watchman','laser',15,15,iron(50),80,1200,85,7,2,
    'guardian',iron(80),120),
]

export function roster(profile='EE') {
  if (profile==='AoC') return expansion
  if (profile==='EE') return infantry
  throw new RangeError('profile')
}
