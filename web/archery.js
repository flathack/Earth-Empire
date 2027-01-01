import {troopRoster} from './troops.js'

// The regular archery line is shared by EE and AoC. Epoch bounds are inclusive.
// Production times use the same river scenario clock as barracks training.
export const archeryRange = {
  id:'archery', object:54, de:'Bogenschießplatz', en:'Archery Range',
  from:2, to:6, price:{wood:225}, ticks:90, hp:1250,
}

const labels = [
  [207, 'slinger', 'Schleuderer', 'Slinger', 'sling'],
  [10, 'bowman', 'Bogenschütze', 'Simple Bowman', 'bow'],
  [296, 'javelin', 'Speerwerfer', 'Javelin Thrower', 'javelin'],
  [277, 'elephant-archer', 'Elefantenbogenschütze', 'Elephant Archer', 'bow'],
  [12, 'chariot-archer', 'Streitwagenbogenschütze', 'Chariot Archer', 'bow'],
  [15, 'composite-bow', 'Kompositbogenschütze', 'Composite Bowman', 'bow'],
  [96, 'pilum', 'Pilumwerfer', 'Pilum Thrower', 'javelin'],
  [16, 'crossbow', 'Armbrustschütze', 'Crossbowman', 'crossbow'],
  [17, 'longbow', 'Langbogenschütze', 'Longbowman', 'bow'],
  [11, 'cavalry-archer', 'Berittener Bogenschütze', 'Cavalry Archer', 'bow'],
]

export const archery = troopRoster(labels, false, true)

// Flaming arrows are a civilization power, not extra training options.
export function roster(profile='EE') {
  if (profile==='EE' || profile==='AoC') return archery
  throw new RangeError('profile')
}
