import assert from 'node:assert/strict'
import {rows,production} from './production-data.mjs'
import {cavalry,stable} from '../web/stable.js'
import {kernel} from '../web/kernel.js'

const here=r=>r.Zuordnungen.split(' | ').includes('b  Stable')
// The printed technology tree retains the sword line in epoch IX.
const last=row=>+row.Bis_roh===8?9:+row.Bis_roh
for(const profile of ['EE','AoC']){
  const combat=rows(profile+'/Kampf')
  const building=rows(profile+'-Bauten').find(r=>r.Objekt==='b  Stable')
  assert.deepEqual(production(building),{price:{wood:stable.wood},ticks:stable.ticks})
  assert.deepEqual([+building.LP,+building.Von_roh+1,last(building)],[stable.hp,3,9])
  const units=rows(profile+'-Objekte').filter(here)
  const upgrades=rows(profile+'-Upgrades').filter(here)
  const links=rows(profile+'/Typwechsel')
  let edges=0
  for(const u of cavalry){
    const c=combat.find(e=>+e.ObjektID===u.object)
    if(u.revision===2)assert.equal(+c.ProjektilID,u.object===513?162:-1,u.id)
    const row=units.find(e=>e.Objekt===c.Objekt)
    assert.deepEqual(production(row),{price:u.price,ticks:u.ticks},u.id)
    assert.deepEqual([+row.Von_roh+1,last(row),+row.Block],[u.from,u.to,u.from],u.id)
    assert.deepEqual([c.LP,c.Angriff,c.Reichweite,c.Intervall_roh,c.Tempo_roh,c.Angriffsklasse,c.FamilieID,c.Waffencode].map(Number),
      [u.hp,u.attack,u.range,u.interval,u.speed,...[13,14,15].map(i=>kernel.stable_field(u.object,i))],u.id)
    if(!u.previous)continue
    const before=cavalry.find(e=>e.id===u.previous)
    const source=combat.find(e=>+e.ObjektID===before.object)
    const link=links.find(e=>e.Alt===source.Objekt&&e.Neu===c.Objekt)
    const upgrade=upgrades.find(e=>e.Kennung===link.Ausloeser)
    assert.equal(+upgrade.Block,u.from)
    if(u.object===2)assert.equal(+upgrade.ID,732)
    assert.deepEqual(production(upgrade),u.upgrade)
    edges++
  }
  assert.equal(edges,5)
  console.log(profile,cavalry.length,'mounted units,',edges,'promotions')
}
