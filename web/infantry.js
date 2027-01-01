import {troopRoster} from './troops.js'

const labels = [
  [170, 'rock-thrower', 'Steinwerfer', 'Rock Thrower', 'stone'],
  [20, 'clubman', 'Keulenkämpfer', 'Clubman', 'club'],
  [262, 'sampson', 'Sampson', 'Sampson', 'log'],
  [24, 'spearman', 'Speerträger', 'Spearman', 'spear'],
  [21, 'maceman', 'Streitkolbenkämpfer', 'Maceman', 'mace'],
  [22, 'shortsword', 'Kurzschwertkämpfer', 'Short Swordsman', 'sword'],
  [25, 'phalanx', 'Phalanx', 'Phalanx', 'spear'],
  [677, 'viking', 'Wikinger', 'Viking', 'axe'],
  [678, 'barbarian', 'Barbar', 'Barbarian', 'axe'],
  [23, 'longsword', 'Langschwertkämpfer', 'Long Swordsman', 'sword'],
  [26, 'pikeman', 'Pikenier', 'Pikeman', 'pike'],
  [28, 'arquebus', 'Arkebusier', 'Arquebusier', 'musket'],
  [29, 'musketeer', 'Musketier', 'Musketeer', 'musket'],
  [368, 'halberdier', 'Hellebardier', 'Halberdier', 'halberd'],
  [676, 'hand-cannon', 'Handkanonier', 'Hand Cannoneer', 'cannon'],
  [673, 'sharpshooter', 'Präzisionsschütze', 'Sharpshooter', 'musket'],
  [512, 'elite-guard', 'Elitegarde', 'Elite Guard', 'musket'],
  [30, 'grenadier', 'Grenadier', 'Grenadier', 'musket'],
  [679, 'partisan', 'Partisan', 'Partisan', 'rifle'],
  [152, 'trench-mortar', 'Grabenmörser', 'Trench Mortar', 'mortar'],
  [657, 'grenade-launcher', 'Granatwerfer', 'Grenade Launcher', 'launcher'],
  [121, 'machine-gun', 'MG-Schütze', 'Machine Gunner', 'machinegun'],
  [204, 'doughboy', 'Frontsoldat', 'Doughboy', 'rifle'],
  [674, 'sniper', 'Scharfschütze', 'Sniper', 'rifle'],
  [31, 'marine', 'Marineinfanterist', 'Marine', 'rifle'],
  [149, 'flamethrower', 'Flammenwerfer', 'Flamethrower', 'flame'],
  [92, 'bazooka', 'Bazookaschütze', 'Bazooka', 'launcher'],
  [219, 'heavy-mortar', 'Schwerer Mörser', 'Heavy Mortar', 'mortar'],
  [19, 'stinger', 'Stinger-Schütze', 'Stinger Soldier', 'launcher'],
  [150, 'sentinel', 'Wachposten', 'Sentinel', 'laser'],
  [151, 'guardian', 'Wächter', 'Guardian', 'laser'],
  [788, 'watchman', 'Wachmann', 'Watchman', 'laser'],
]

export const infantry = troopRoster(labels, false, false)
const expansion = troopRoster(labels, true, false)

export function roster(profile='EE') {
  if (profile==='AoC') return expansion
  if (profile==='EE') return infantry
  throw new RangeError('profile')
}
