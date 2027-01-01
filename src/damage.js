import {hunters} from '../web/submarine.js'
import {cavalry} from '../web/stable.js'
import {isGenerated,terrainHeight} from '../web/terrain-rules.js'
import {lowWord,highWord,thirdWord,fourthWord,hasBonus} from '../web/civilizations.js'
import {heroes} from '../web/warriors.js'
import { kernel } from '../web/kernel.js'
import {frigates} from '../web/navy.js'
import {siege} from '../web/siege.js'
import { roster } from '../web/infantry.js'
import { roster as archers } from '../web/archery.js'

// The host maps simulation types to combat objects, distinct from training
// IDs. Weapon classes, armor, target families and profile gates live in Rust.
import {wonders} from '../web/wonders.js'
const structures = new Map([
  ['wall',kernel.fort_object(1)],['tower',kernel.fort_object(3)],['gate',kernel.fort_object(2)],
  ...Object.entries(wonders).map(([kind,[id]])=>[kind,id]),
  ['temple',39], ['priest',1], ['prophet',216],
  ['stable',64], ['hospital', 62], ['siege',63],
  ['airfield',kernel.airfield_stat(0)], ['navalYard',65], ['dock', 36], ['boat', 108], ['deer', 261], ['villager', 32], ['settlement', 43], ['town', 35], ['capital', 41], ['house', 37],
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
for(const sub of hunters)power.set(sub.object,sub.attack)

function roundingMode(mode) {
  return mode==='up'?1:mode==='down'?2:mode==='truncate'?3:0
}

export function round(value, mode) {
  return kernel.damage_round(value,roundingMode(mode))
}

export function damage(profile, attackerObjectID, targetObjectID, options = {}) {
  if (profile !== 'EE' && profile !== 'AoC') return 0
  if(!Number.isSafeInteger(attackerObjectID)||!Number.isSafeInteger(targetObjectID)||
    attackerObjectID<0||targetObjectID<0||attackerObjectID>0xffffffff||targetObjectID>0xffffffff)return 0
  const {attack=power.get(attackerObjectID),armor,extraArmor=0,morale=0,moraleLimit=10,
    attackMask:a=0,defenseMask:b=0,computerDifficulty:difficulty}=options
  if(![attack,morale,moraleLimit].every(Number.isFinite)||armor!==undefined&&!Number.isFinite(armor))return 0
  // Only private rule probes supply status, height or an armor override.
  return kernel.combat_damage(profile==='AoC',attackerObjectID,targetObjectID,attack,armor??NaN,extraArmor,
    options.attackLevels??0,options.defenseLevels??0,
    lowWord(a),highWord(a),thirdWord(a),fourthWord(a),
    lowWord(b),highWord(b),thirdWord(b),fourthWord(b),
    morale,moraleLimit,roundingMode(options.rounding),
    options.objectClass===5?options.heightDifference:NaN,!!options.aocStatus,
    difficulty==='easy'?66:difficulty==='hard'?150:100)
}

export function targetFamily(object){
  if(Number.isInteger(object)&&object>=0&&object<=0xffffffff)return kernel.combat_family(object)||undefined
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
