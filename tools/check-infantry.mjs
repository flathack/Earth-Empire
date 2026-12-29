// Run locally with node tools/check-infantry.mjs. Only the fact model ships.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { roster } from '../web/infantry.js'

function rows(file) {
  const csv=readFileSync(new URL('../local/recherche/'+file+'.csv',import.meta.url),'utf8')
  const [header,...lines]=csv.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
  const names=header.split(';')
  return lines.map((line,i)=>{
    const fields=line.split(';')
    assert.equal(fields.length,names.length,`${file} row ${i+2} column count`)
    return Object.fromEntries(names.map((name,j)=>[name,fields[j].replace(/^"(.*)"$/,'$1').replaceAll('""','"')]))
  })
}

function production(record) {
  const price={}
  for (const [key,label] of Object.entries({food:'Nahrung',wood:'Holz',stone:'Stein',gold:'Gold',iron:'Eisen'})) {
    assert.match(record[label],/^\d+$/)
    if (+record[label]) price[key]=+record[label]
  }
  return {price,ticks:Number(record.Zeit_roh)/500}
}

const barracks=row=>row.Zuordnungen.split(' | ').includes('b  Barracks')
// The expansion readme lists the Radio Man for scenarios, and the other
// three variants as unique civilization powers.
const special=/^x|\(Crusader\)$| - (Radio Man|SAS Explosive Expert|Cyber Ninja)$/
for (const profile of ['EE','AoC']) {
  const units=roster(profile)
  const combat=rows(profile+'/Kampf')
  const trainable=rows(profile+'-Objekte').filter(row=>barracks(row) &&
    Number(row.Angriff_roh)>0 && !special.test(row.Objekt))
  const upgrades=rows(profile+'-Upgrades').filter(barracks)
  const links=rows(profile+'/Typwechsel').filter(link=>link.Ausloeser &&
    upgrades.some(upgrade=>upgrade.Kennung===link.Ausloeser))
  assert.equal(units.length,trainable.length,profile+' standard barracks count')
  assert.equal(new Set(units.map(u=>u.id)).size,units.length)
  assert.equal(new Set(units.map(u=>u.object)).size,units.length)
  let edges=0
  for (const u of units) {
    const label=profile+' '+u.id
    assert.match(u.id,/^[a-z]+(-[a-z]+)*$/)
    assert.ok(u.de && u.en && u.gear,label)
    const stats=combat.find(e=>Number(e.ObjektID)===u.object)
    assert.ok(stats,label+' combat object')
    const row=trainable.find(e=>e.Objekt===stats.Objekt)
    assert.ok(row,label+' barracks entry')
    assert.deepEqual({price:u.price,ticks:u.ticks},production(row),label+' training')
    assert.deepEqual([u.from,u.to],[Number(row.Von_roh)+1,Number(row.Bis_roh)],label+' epochs')
    assert.equal(u.from,Number(row.Block),label+' block')
    assert.deepEqual([u.hp,u.attack,u.range,u.interval],
      [stats.LP,stats.Angriff,stats.Reichweite,stats.Intervall_roh].map(Number),label+' combat')
    assert.deepEqual([u.hp,u.attack],[+row.LP,+row.Angriff_roh],label+' training values')
    const matches=links.filter(link=>link.Neu===stats.Objekt)
    if (!matches.length) {
      assert.deepEqual([u.previous,u.upgrade],[null,null],label+' root')
      continue
    }
    assert.equal(matches.length,1,label+' incoming upgrades')
    const link=matches[0]
    const before=units.find(e=>e.id===u.previous)
    assert.ok(before && before.from<u.from && before.to>=u.from,label+' predecessor epoch')
    assert.equal(combat.find(e=>Number(e.ObjektID)===before.object)?.Objekt,link.Alt,label+' predecessor')
    const upgrade=upgrades.find(e=>e.Kennung===link.Ausloeser)
    assert.equal(Number(upgrade.Block),u.from,label+' upgrade epoch')
    assert.deepEqual(u.upgrade,production(upgrade),label+' upgrade cost')
    edges++
  }
  console.log(`${profile} · ${units.length} barracks units · ${edges} verified upgrade links`)
}
