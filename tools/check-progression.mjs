// Count reference stages by effect, age and site, not just by epoch.
// Only aggregate counts from the optional private tables leave this script.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalogue} from './catalogue.mjs'
import {validateTiers} from '../web/progression.js'

const ee=catalogue('EE')
const sites=new Map([['Zentrum','town'],['Kornspeicher','granary'],['Hospital','hospital'],
  ['Universität','university'],['Tempel','temple']])
const effects=new Map([
  ['Schiffsreparaturen beschleunigen','dockRepair'],
  ['Jagen und Sammeln verbessern','forage'],
  ['Stein schneller gewinnen','stone'],['Holz schneller schlagen','wood'],
  ['Goldabbau verbessern','gold'],['Eisenabbau verbessern','iron'],['Feldarbeit verbessern','farm'],
  ['Gebäudesicht erweitern','buildingSight'],['Gebäudestabilität verbessern','buildingHp'],
  ['Tribut günstiger machen','fee'],
])
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const reference=new Map()
for(const line of read('docs/recherche/forschung.md').split(/\r?\n/)){
  const [,where,what,ages]=line.split('|').map(s=>s.trim())
  if(!sites.has(where))continue
  const site=sites.get(where)
  let previous=0
  for(const epoch of ages.split(',').map(Number)){
    assert.ok(Number.isInteger(epoch)&&epoch>previous&&epoch<=14)
    previous=epoch
    const key=[site,effects.get(what)??what,epoch].join('/')
    assert.ok(!reference.has(key),key)
    reference.set(key,{site,epoch})
  }
}
assert.equal(reference.size,88)
const unmatched=new Map(reference)
for(const {site,epoch,effect} of ee.research){
  const key=[site,effect.harvest?.resource??Object.keys(effect)[0],epoch].join('/')
  assert.ok(unmatched.delete(key),'Unmatched or duplicate technology '+key)
}
for(const site of sites.values()){
  const count=rows=>[...rows.values()].filter(r=>r.site===site).length
  console.log(site,count(reference)-count(unmatched),'of',count(reference))
}
validateTiers(ee.research,14)
for(const site of new Set(ee.units.map(u=>u.site)))validateTiers(ee.units.filter(u=>u.site===site),14)
const upgrades=ee.units.filter(u=>u.previous)
console.log('EE research',ee.research.length,'of',reference.size,'land unit pairs',upgrades.length)

if(process.argv.includes('--local')){
  const rows=name=>{
    const [header,...lines]=read('local/recherche/EE/'+name+'.csv').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
    const keys=header.split(';')
    return lines.map(line=>{
      const values=line.split(';')
      assert.equal(values.length,keys.length)
      return Object.fromEntries(keys.map((k,i)=>[k,values[i].replace(/^"(.*)"$/,'$1').replaceAll('""','"')]))
    })
  }
  const changes=rows('Typwechsel')
  const objects=new Map(rows('Kampf').map(r=>[Number(r.ObjektID),r.Objekt]))
  assert.equal(changes.length,157,'Unexpected number of type changes')
  const names=new Map(ee.units.map(u=>[u.id,objects.get(u.object)]))
  const matched=new Set()
  for(const unit of upgrades){
    const from=names.get(unit.previous),to=names.get(unit.id)
    assert.ok(from&&to,'Missing combat object for '+unit.id)
    const hits=changes.filter(r=>r.Alt===from&&r.Neu===to)
    assert.ok(hits.length,'Missing reference edge for '+unit.id)
    for(const row of hits)matched.add(row)
  }
  console.log('EE reference rows with a land unit pair',matched.size,'of',changes.length)
  let previous=names.get('boat')
  for(const hull of ee.refits){
    const target=objects.get(hull.object)
    const hits=changes.filter(row=>row.Alt===previous&&row.Neu===target)
    assert.ok(previous&&target&&hits.length,'Missing reference edge for fishing boat')
    for(const row of hits)matched.add(row)
    previous=target
  }
  console.log('EE reference rows including fishing refits',matched.size,'of',changes.length)
}else console.log('EE private type-change table not checked (use --local)')
