import {cavalry} from '../web/stable.js'
import {isGenerated,terrainHeight} from '../web/terrain-rules.js'
import {thirdWord,hasBonus,troopStat} from '../web/civilizations.js'
import {warriors,strategists,heroes} from '../web/warriors.js'
import { kernel } from '../web/kernel.js'
import {frigates} from '../web/navy.js'
import {siege} from '../web/siege.js'
import { roster } from '../web/infantry.js'
import { roster as archers } from '../web/archery.js'

// River scenario, direct hits only. IDs are Kampf.ObjektID, not training IDs.
// Equal for both profiles except the expansion's Watchman. This is the subset
// of combat properties used here, not a general-purpose unit catalogue.
import {wonders} from '../web/wonders.js'
const structures = new Map([
  ['wall',kernel.fort_object(1)],['tower',kernel.fort_object(3)],['gate',kernel.fort_object(2)],
  ...Object.entries(wonders).map(([kind,[id]])=>[kind,id]),
  ['temple',39], ['priest',1], ['prophet',216],
  ['stable',64], ['hospital', 62], ['siege',63],
  ['dock', 36], ['boat', 108], ['deer', 261], ['villager', 32], ['settlement', 43], ['town', 35], ['capital', 41], ['house', 37],
  ['barracks', 34], ['farm', 42], ['granary', 52], ['archery', 54], ['university', 60],
])
export function structureID(profile, type) {
  return profile === 'EE' || profile === 'AoC' ? structures.get(type) ?? null : null
}

const power = new Map([...roster('AoC'), ...archers('AoC'),...siege].map(troop => [troop.object, troop.attack]))
for(const w of heroes)power.set(w.object,w.attack)
for(const ship of frigates)power.set(ship.object,ship.attack)
power.set(32, 5)
for(const u of cavalry)power.set(u.object,u.attack)
const combat = new Map()
const shock = 0, arrow = 1, pierce = 2, gun = 3, laser = 4, missile = 5
function register(ids, attackClass, family, weapon, armor = {}) {
  for (const id of ids) combat.set(id, { power:power.get(id), attackClass, family, weapon, armor })
}
for(const w of strategists)register([w.object],55,8,missile,{0:w.shock,2:w.pierce})
for(const w of warriors)register([w.object],55,8,missile,{0:kernel.warrior_shock(w.from),2:kernel.warrior_pierce(w.from)})
register([102,287],19,30,shock)
register([103,308],null,30,shock)
register([14],10,39,missile,{1:5,2:4})
register([144],10,39,missile,{1:5,2:4,3:12})
register([104],6,31,gun,{1:8,2:6,5:4})
register([105],6,31,gun,{1:13,2:4,3:17,5:4})
for(const {object,gear,attack} of siege){
  if(gear!=='field-gun')continue
  const attackClass=kernel.gun_class(object),family=kernel.gun_family(object)
  if(!attackClass||!family)throw new Error('Missing gun combat profile '+object)
  const armor=Array.from({length:6},(_,weapon)=>kernel.gun_armour(object,weapon))
  combat.set(object,{power:attack,attackClass,family,weapon:gun,armor,fieldGun:true})
}
register([32], 38, 36, missile)
register([1], null, 6, missile)
register([216], null, 23, missile)
register([108], null, 9, missile)
for(const [level,ship] of frigates.entries()){
  const armor=Array.from({length:6},(_,weapon)=>kernel.frigate_armour(level,weapon))
  register([ship.object],kernel.frigate_class(level),kernel.frigate_family(level),kernel.frigate_weapon(level),armor)
}
register([0x10001,0x10002,0x10003,275,266,245,658,59,58,34,35,36,37,41,42,43,52,54,60,62,63,64,39], null, 3, gun)
register([170], 0, 23, shock, {1:2, 2:2})
register([20], 48, 13, shock, {1:1})
register([21], 48, 13, shock, {1:4})
register([22,23], 48, 13, shock, {1:6})
register([24], 53, 40, pierce, {0:2})
register([25], 53, 40, pierce, {0:3})
register([26], 53, 40, pierce, {0:6, 2:4})
register([368], 17, 40, pierce, {0:4})
register([262], 19, 31, gun)
register([677], 46, 45, missile)
register([678], 43, 13, shock, {0:2, 1:4, 2:2})
register([28,29,30], 14, 12, gun, {2:10})
register([676], 56, 23, gun)
register([673,674], 39, 23, gun)
register([512], 25, 52, gun, {3:10})
register([679], 50, 23, gun, {2:10})
register([152,219], 57, 23, gun)
register([657,92], 52, 23, missile)
register([121], 2, 38, gun, {3:9})
register([204,31], 32, 12, gun)
register([149], 45, 23, gun)
register([19], 7, 32, missile, {3:8})
register([150,151], 32, 12, laser)
register([788], 32, 12, laser, {3:5, 4:5, 5:5})
// The range trains both arrow and piercing units. Mounted archers use a
// separate attack class even when firing the same type of weapon.
register([207], 21, 29, arrow, {2:2})
register([10], 21, 29, arrow, {1:1, 2:3})
register([15], 21, 29, arrow, {1:2, 2:7})
register([17], 21, 29, arrow, {1:3, 2:7})
register([296], 21, 10, pierce, {0:4})
register([96], 21, 10, pierce, {0:5})
register([12], 54, 54, arrow, {1:1, 2:4})
register([11], 54, 54, arrow, {0:6, 2:4})
register([277], 21, 49, arrow, {1:3, 2:5})
register([16], 39, 29, arrow)
// Additional targets and attackers in the isolated runtime measurements.
for(const {object} of cavalry){
  const field=i=>kernel.stable_field(object,i)
  register([object],field(13),field(14),field(15),Array.from({length:6},(_,w)=>kernel.stable_armour(object,w)))
}
register([261], null, 17, shock)
register([5], null, 5, missile) // aircraft target only

// Target family -> attack class -> percentage. Only non-neutral interactions.
const percentage = {
  8: {2:150,3:50,4:150,6:50,7:0,9:0,11:0,12:0,18:0,19:0,21:85,22:50,25:75,26:150,27:150,31:250,32:90,33:200,35:75,36:0,37:0,39:300,40:50,41:50,42:50,54:50,58:50},
  6: {2:300, 7:0, 14:75, 32:75, 39:1200},
  3: {55:50,0:50, 2:20, 14:20, 17:33, 21:20, 25:20, 32:10, 38:25, 43:33,
    45:150, 46:33, 48:33, 49:33, 50:50, 52:50, 53:33, 54:20, 56:50, 57:50},
  9: {8:0,9:0,12:0,16:44,20:0,36:0,37:0,40:190,41:75,51:0},
  10: {2:300, 25:175, 39:1200, 46:300, 48:80, 53:60, 54:135},
  12: {55:90,2:300, 14:90, 25:175, 32:90, 39:1200, 48:85, 49:150, 53:70, 54:85},
  13: {55:125,2:300, 14:300, 25:175, 32:175, 39:1200, 43:175, 48:150, 49:150},
  15: {2:350, 17:220, 38:125, 48:150, 49:150, 53:140},
  17: {1:0, 9:0, 11:0, 12:0, 18:0, 23:150, 27:44, 36:0, 37:0, 40:0, 41:0, 47:0},
  23: {2:300, 25:175, 39:1200, 49:200},
  29: {39:1200, 43:250, 46:400},
  31: {1:30,2:150,4:33,5:150,10:70,33:33,34:30,35:75,44:12,49:125},
  39: {3:200,6:135,14:33,16:150,21:20,22:20,23:200,26:200,28:200,29:200,39:20,44:20,54:20},
  32: {2:200},
  36: {17:200, 25:50, 38:300, 39:300, 46:200, 48:200, 49:125},
  38: {2:210, 14:50, 32:50, 39:1200, 52:50, 57:150},
  40: {2:300, 14:170, 25:175, 39:1200, 43:125, 54:140},
  45: {2:300, 14:150, 21:15, 25:175, 32:175, 39:1200, 49:200, 54:15},
  49: {43:200, 46:300, 48:200, 49:200, 53:200},
  52: {2:300, 14:80, 25:175, 39:1200, 49:200},
  54: {43:250, 46:400, 49:175},
}

function familyPercent(family, attackClass) {
  if (family === 30) return kernel.ram_incoming(attackClass)
  if (family === 5) return attackClass === 7 ? 100 : attackClass === 50 ? 75 : 0
  if (attackClass === 7) return 0
  if (attackClass === 19) return family === 3 ? 100 : 0
  return percentage[family][attackClass] ?? 100
}

function roundingMode(mode) {
  return mode==='up'?1:mode==='down'?2:mode==='truncate'?3:0
}

export function round(value, mode) {
  return kernel.damage_round(value,roundingMode(mode))
}

export function damage(profile, attackerObjectID, targetObjectID, options = {}) {
  if (profile !== 'EE' && profile !== 'AoC') return 0
  if (profile === 'EE' && ([788,818].includes(attackerObjectID) || [788,818].includes(targetObjectID))) return 0
  const attacker = combat.get(attackerObjectID), target = combat.get(targetObjectID)
  if (!attacker || !target || attacker.attackClass === null) return 0
  const { attack = attacker.power, armor = target.armor[attacker.weapon] ?? 0,
    rounding = 'nearest', morale = 0, moraleLimit = 10 } = options
  const percent = target.family===41||target.family===48||target.family===14||target.family===19||
    (attacker.attackClass===13||attacker.attackClass===16||attacker.attackClass===42)&&target.family!==5?
    kernel.stable_percent(attacker.attackClass,target.family):attacker.fieldGun||attacker.attackClass===6||attacker.attackClass===10||
    target.family===4||target.family===11||target.family===53
    ? kernel.gun_percent(attacker.attackClass,target.family,targetObjectID)
    : familyPercent(target.family, attacker.attackClass)
  if (!percent || attack <= 0 || ![attack, armor, morale, moraleLimit].every(Number.isFinite)) return 0
  // The host chooses the profile. Status and height are explicit probes,
  // never taken from a player's order or inferred from the terrain.
  const expansion=profile==='AoC'
  const difficulty=expansion&&options.computerDifficulty
  const improved=options.attackLevels?kernel.attribute_value(attackerObjectID,options.attackLevels,0,attack):attack
  const strength=options.attackMask?troopStat(options.attackMask,attackerObjectID,0,improved):improved
  const protection=options.defenseLevels&&attacker.weapon<3?
    kernel.attribute_value(targetObjectID,options.defenseLevels,4+attacker.weapon,armor):armor
  // Only the first three weapons have purchased ranks. The civilization
  // armor multiplier also applies to an existing gun, laser or missile shield.
  const shield=(options.defenseMask?
    troopStat(options.defenseMask,targetObjectID,4,protection):protection)+(options.extraArmor??0)
  return kernel.direct_damage(strength,shield,attacker.weapon,target.weapon,percent,
    morale,moraleLimit,roundingMode(rounding),
    options.objectClass===5?options.heightDifference:NaN,
    expansion&&!!options.aocStatus,difficulty==='easy'?66:difficulty==='hard'?150:100)
}

// Expose only the classification of an existing project object to rule audits.
export function targetFamily(object){
  return combat.get(object)?.family
}

// Shots store the launch point even after the attacker has moved or died.
// Only generated maps have authoritative terrain relief.
export function downhillDamage(game,source,target,points){
  const mask=game.players[source.owner]?.civilization?.mask
  if(!points||!mask||!hasBonus(mask,71)||!isGenerated(game.settings)||target.owner<0)return points
  const origin=terrainHeight(game.settings,source.sx??source.x,source.sz??source.z)
  const destination=terrainHeight(game.settings,target.x,target.z)
  return kernel.civ_downhill(thirdWord(mask),origin,destination,points)
}
