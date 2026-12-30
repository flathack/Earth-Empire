import {cavalry} from '../web/stable.js'
import {siege} from '../web/siege.js'
// Optional local consistency check. Needs the private research tables.
// Only counts are printed. No source rows are copied to the repository.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { damage, structureID } from '../src/damage.js'
import { roster } from '../web/infantry.js'
import { roster as archers } from '../web/archery.js'

function rows(file) {
  const csv = readFileSync(new URL('../local/recherche/' + file + '.csv', import.meta.url), 'utf8')
  const [header, ...lines] = csv.trim().split(/\r?\n/).map(line => line.split(';'))
  return lines.map(row => Object.fromEntries(header.map((k, i) => [k, row[i]])))
}

const hits = rows('Treffer'), morale = rows('Moral')
const weapons = ['Shock','Arrow','Pierce','Gun','Laser','Missile']
const armor = ['Schutz196','Schutz200','Schutz204','Schutz208','Schutz212','F216']

for (const profile of ['EE', 'AoC']) {
  const units = rows(profile + '/Kampf')
  const byID = new Map(units.map(u => [+u.ObjektID, u]))
  const byName = new Map(units.map(u => [u.Objekt, +u.ObjektID]))
  const weapon = rows(profile + '/Waffenmatrix')
  const family = rows(profile + '/Familienmatrix')
  const troops = [...roster(profile), ...archers(profile),...siege,...cavalry]
  const attackers = [...troops.filter(t => t.attack > 0).map(t => t.object), structureID(profile,'villager')]
  const targets = [...attackers, ...troops.filter(t => t.attack === 0).map(t => t.object), 5, ...['settlement','town','capital','house','barracks','farm','granary','archery','stable','siege','university'].map(t => structureID(profile,t))]
  // Compare integer hundredths against the private matrices independently
  // from the abbreviated runtime rules and their floating point rounding.
  for (const a of attackers) for (const b of targets) {
    const source = byID.get(a), target = byID.get(b)
    const w = +weapon[target.Waffencode][weapons[source.Waffencode]]
    const f = +family[target.FamilieID]['K' + source.Angriffsklasse]
    const score = +source.Angriff * w * f - 10000 * +target[armor[source.Waffencode]]
    const lower = Math.floor(score / 10000)
    const fraction = score - lower * 10000
    const rounded = lower + Number(fraction > 5000 || (fraction === 5000 && lower % 2 !== 0))
    assert.equal(damage(profile,a,b), w * f <= 0 ? 0 : Math.max(1,rounded), profile + ' ' + a + ' -> ' + b)
  }
  const direct = hits.filter(r => r.Ausgabe === profile)
  for (const r of direct) {
    assert.equal(damage(profile,byName.get(r.Angreifer),byName.get(r.Ziel),{
      attack:+r.Angriff, armor:+r.Schutz, rounding:r.Rundung, aocStatus:+r.AoC_Status,
      objectClass:+r.Klasse_Test, heightDifference:+r.Hoehendifferenz,
    }), +r.Uebergabewert, profile + ' direct hit ' + direct.indexOf(r))
  }
  // With no armour or counter, the citizen against the spearman reproduces
  // the input integer unchanged. Unknown status fields follow this stage.
  const receivers = morale.filter(r => r.Ausgabe === profile)
  for (const r of receivers) {
    assert.equal(damage(profile,32,24,{
      attack:+r.Eingabe, morale:+r.Held_aktiv ? +r.Stufe : 0,
      moraleLimit:r.Quelle === 'Gebäude' ? +r.Gebaeudelimit : 10,
    }), +r.Nach_Moral, profile + ' morale ' + receivers.indexOf(r))
  }
  console.log(profile, {pairs:attackers.length * targets.length, direct:direct.length, beforeStatus:receivers.length})
}
