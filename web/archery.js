// The regular archery line is shared by EE and AoC. Epoch bounds are inclusive.
// Production times use the same river scenario clock as barracks training.
export const archeryRange = {
  id:'archery', object:54, de:'Bogenschießplatz', en:'Archery Range',
  from:2, to:6, price:{wood:225}, ticks:90, hp:1250,
}

const woodGold = (wood,gold=wood) => ({wood,gold})
function unit(id,object,de,en,gear,from,to,price,ticks,hp,attack,range,interval,
              previous=null,upgradeCost,upgradeTicks=100) {
  // Mounted and chariot archers cost two population (manual p. 272).
  const population=['chariot-archer','cavalry-archer','elephant-archer'].includes(id) ? 2 : 1
  return {id,object,de,en,gear,from,to,price,ticks,hp,attack,range,interval,previous,population,
    upgrade:previous ? {price:woodGold(upgradeCost),ticks:upgradeTicks} : null}
}

export const archery = [
  unit('slinger',207,'Schleuderer','Slinger','sling',2,6,woodGold(30),76,70,9,3,2),
  unit('bowman',10,'Bogenschütze','Simple Bowman','bow',3,6,woodGold(40,30),76,95,9,4,2,
    'slinger',25),
  // Both installed editions place the javelin in IV, despite the printed III.
  unit('javelin',296,'Speerwerfer','Javelin Thrower','javelin',4,5,woodGold(40,30),76,130,11,3,2),
  unit('elephant-archer',277,'Elefantenbogenschütze','Elephant Archer','bow',4,4,
    {food:120,gold:80},80,600,25,4,2),
  unit('chariot-archer',12,'Streitwagenbogenschütze','Chariot Archer','bow',4,6,
    woodGold(60,45),76,180,17,4,2),
  unit('composite-bow',15,'Kompositbogenschütze','Composite Bowman','bow',5,6,
    woodGold(40,30),76,145,13,5,2,'bowman',65),
  unit('pilum',96,'Pilumwerfer','Pilum Thrower','javelin',5,5,woodGold(40,30),76,155,13,4,2,
    'javelin',45),
  unit('crossbow',16,'Armbrustschütze','Crossbowman','crossbow',5,6,woodGold(100),200,125,40,7,10),
  unit('longbow',17,'Langbogenschütze','Longbowman','bow',6,6,woodGold(40,30),76,190,17,6,2,
    'composite-bow',55),
  unit('cavalry-archer',11,'Berittener Bogenschütze','Cavalry Archer','bow',6,6,
    woodGold(60,45),76,275,23,5,2,'chariot-archer',80,116),
]

// AoC's flaming arrows are a Greek civilization power. They do not unlock
// three additional standard training options for every civilization.
export function roster(profile='EE') {
  if (profile==='EE' || profile==='AoC') return archery
  throw new RangeError('profile')
}
