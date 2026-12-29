import { roster } from '../web/infantry.js'
import { roster as archers } from '../web/archery.js'

// River scenario, direct hits only. IDs are Kampf.ObjektID, not training IDs.
// Equal for both profiles except the expansion's Watchman. This is the subset
// of combat properties used here, not a general-purpose unit catalogue.
const structures = new Map([
  ['deer', 261], ['villager', 32], ['settlement', 43], ['town', 35], ['capital', 41], ['house', 37],
  ['barracks', 34], ['farm', 42], ['granary', 52], ['archery', 54], ['university', 60],
])
export function structureID(profile, type) {
  return profile === 'EE' || profile === 'AoC' ? structures.get(type) ?? null : null
}

const power = new Map([...roster('AoC'), ...archers('AoC')].map(troop => [troop.object, troop.attack]))
power.set(32, 5)
power.set(136, 17)
const combat = new Map()
const shock = 0, arrow = 1, pierce = 2, gun = 3, laser = 4, missile = 5
function register(ids, attackClass, family, weapon, armor = {}) {
  for (const id of ids) combat.set(id, { power:power.get(id), attackClass, family, weapon, armor })
}
register([32], 38, 36, missile)
register([34,35,37,41,42,43,52,54,60], null, 3, gun)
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
register([136], 49, 15, shock, {1:6})
register([261], null, 17, shock)
register([5], null, 5, missile) // aircraft target only

// Target family -> attack class -> percentage. Only non-neutral interactions.
const percentage = {
  3: {0:50, 2:20, 14:20, 17:33, 21:20, 25:20, 32:10, 38:25, 43:33,
    45:150, 46:33, 48:33, 49:33, 50:50, 52:50, 53:33, 54:20, 56:50, 57:50},
  10: {2:300, 25:175, 39:1200, 46:300, 48:80, 53:60, 54:135},
  12: {2:300, 14:90, 25:175, 32:90, 39:1200, 48:85, 49:150, 53:70, 54:85},
  13: {2:300, 14:300, 25:175, 32:175, 39:1200, 43:175, 48:150, 49:150},
  15: {2:350, 17:220, 38:125, 48:150, 49:150, 53:140},
  17: {1:0, 9:0, 11:0, 12:0, 18:0, 23:150, 27:44, 36:0, 37:0, 40:0, 41:0, 47:0},
  23: {2:300, 25:175, 39:1200, 49:200},
  29: {39:1200, 43:250, 46:400},
  31: {2:150, 49:125},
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
  if (family === 5) return attackClass === 7 ? 100 : attackClass === 50 ? 75 : 0
  if (attackClass === 7) return 0
  if (attackClass === 19) return family === 3 ? 100 : 0
  return percentage[family][attackClass] ?? 100
}

export function round(value, mode) {
  if (mode === 'up') return Math.ceil(value)
  if (mode === 'down') return Math.floor(value)
  if (mode === 'truncate') return Math.trunc(value)
  // x87 nearest rounds ties to even. The live match mode is unconfirmed.
  const floor = Math.floor(value)
  return value - floor === 0.5 ? floor + (floor & 1) : Math.round(value)
}

export function damage(profile, attackerObjectID, targetObjectID, options = {}) {
  if (profile !== 'EE' && profile !== 'AoC') return 0
  if (profile === 'EE' && (attackerObjectID === 788 || targetObjectID === 788)) return 0
  const attacker = combat.get(attackerObjectID), target = combat.get(targetObjectID)
  if (!attacker || !target || attacker.attackClass === null) return 0
  const { attack = attacker.power, armor = target.armor[attacker.weapon] ?? 0,
    rounding = 'nearest', morale = 0, moraleLimit = 10 } = options
  const percent = familyPercent(target.family, attacker.attackClass)
  if (!percent || attack <= 0 || ![attack, armor, morale, moraleLimit].every(Number.isFinite)) return 0
  const counter = (attacker.weapon === shock && target.weapon === arrow) ||
    (attacker.weapon === arrow && target.weapon === pierce) ||
    (attacker.weapon === pierce && target.weapon === shock)
  let hit = attack * (counter ? 1.5 : 1) * percent / 100
  // Only for explicit runtime probes. No automatic mapping from terrain,
  // civilisation or unit to either of these unconfirmed conditions.
  if (profile === 'AoC' && options.aocStatus) hit *= 1.5
  hit -= armor
  if (options.objectClass === 5) {
    if (options.heightDifference >= 0.82) hit *= 1.5
    else if (options.heightDifference <= -0.41) hit *= 0.8
  }
  // The expansion's readme gives AI damage percentages, but does not
  // specify rounding. Apply to net damage before the single direct-hit
  // rounding step. Keep the unrelated status probe above independent.
  if(profile==='AoC'){
    if(options.computerDifficulty==='easy')hit=hit*66/100
    else if(options.computerDifficulty==='hard')hit=hit*150/100
  }
  const direct = Math.max(1, round(hit, rounding))
  const levels = Math.max(0, Math.trunc(Math.min(10, morale, moraleLimit)))
  return direct - round(direct * levels / 10, rounding)
}

// Expose only the classification of an existing project object to rule audits.
export function targetFamily(object){
  return combat.get(object)?.family
}
