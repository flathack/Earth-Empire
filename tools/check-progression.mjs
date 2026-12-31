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
  ['Bürger und Hunde widerstandsfähiger machen, Bürgerangriff stärken','citizenCombat'],
  ['Heiltempo und Wirkungsradius erhöhen','healing'],
  ['Bürger beschleunigen','citizenSpeed'],
  ['Bevölkerungslimit um je fünf Plätze erhöhen','population'],
  ['Schutzradius der Universität vergrößern','universityWard'],
  ['Propheten widerstandsfähiger machen','prophetHp'],
  ['Propheten beschleunigen','prophetSpeed'],
  ['Aktionsradius der Propheten vergrößern','prophetRange'],
  ['Schutzradius des Tempels erweitern','templeWard'],
  ['Priester widerstandsfähiger machen','priestHp'],
  ['Priester beschleunigen','priestSpeed'],
  ['Bekehrungsreichweite erhöhen','conversionRange'],
  ['Erst Priester, danach auch Gebäude als Ziele zulassen','conversionTarget'],
  ['Erholung zwischen Bekehrungen beschleunigen','conversionCooldown'],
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
    assert.ok(effects.has(what),'Unknown documented effect '+what)
    const key=[site,effects.get(what),epoch].join('/')
    assert.ok(!reference.has(key),key)
    reference.set(key,{site,epoch})
  }
}
assert.equal(reference.size,88)
// Fortifications belong to the separate upgrade table, checked with
// tools/check-research.mjs and tools/fort-audit.py against the local profiles.
const upgradesByRank=ee.research.filter(r=>r.effect.fortRank!==undefined)
assert.deepEqual(upgradesByRank.map(r=>[r.site,r.effect.fortRank,r.epoch]),
  [3,4,6,8,10,13].map((epoch,i)=>['town',i+1,epoch]))
const unmatched=new Map(reference)
for(const {site,epoch,effect} of ee.research){
  if(effect.fortRank!==undefined)continue
  const key=[site,effect.harvest?.resource??Object.keys(effect)[0],epoch].join('/')
  assert.ok(unmatched.delete(key),'Unmatched or duplicate technology '+key)
}
for(const site of sites.values()){
  const count=rows=>[...rows.values()].filter(r=>r.site===site).length
  console.log(site,count(reference)-count(unmatched),'of',count(reference))
}
validateTiers(ee.research,14)
for(const site of new Set(ee.units.map(u=>u.site))){
  const units=ee.units.filter(u=>u.site===site)
  if(site==='airfield'){
    // Like check_fighters in earth-rules, allow only this exact chain with two XI tiers.
    assert.deepEqual(units.map(u=>[u.id,u.previous,u.from,u.to]),
      [10,11,11,12,13,14].map((from,i)=>['fighter-'+i,i?'fighter-'+(i-1):undefined,from,14]))
  }else validateTiers(units,14)
}
const land=ee.units.filter(u=>u.previous&&!['dock','navalYard','airfield'].includes(u.site))
const subs=ee.units.filter(u=>u.previous&&u.site==='navalYard')
const fighters=ee.units.filter(u=>u.previous&&u.site==='airfield')
const fleet=ee.units.filter(u=>u.previous&&u.site==='dock'&&!u.cargo)
const ferries=ee.units.filter(u=>u.previous&&u.site==='dock'&&u.cargo)
assert.equal(unmatched.size,0)
console.log('EE research',ee.research.length-upgradesByRank.length,'of',reference.size,
  'fort upgrades',upgradesByRank.length,'land unit pairs',land.length,'frigate pairs',fleet.length,'transport pairs',ferries.length,
  'submarine pairs',subs.length,'fighter pairs',fighters.length)

if(process.argv.includes('--local')){
  const rows=(name,dir='EE/')=>{
    const [header,...lines]=read('local/recherche/'+dir+name+'.csv').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
    const keys=header.split(';')
    return lines.map(line=>{
      const values=line.split(';')
      assert.equal(values.length,keys.length)
      return Object.fromEntries(keys.map((k,i)=>[k,values[i].replace(/^"(.*)"$/,'$1').replaceAll('""','"')]))
    })
  }
  // Compare each active entry to one documented stage, including effects
  // still unavailable for purchase. Multi-effect entries count only once.
  const buildings=new Map([['b  Temple','temple'],['b  Hospital','hospital'],
    ['b  University','university'],['b  Town Center','town'],['b  Granary','granary']])
  const field=new Map([
    ['town/Stein','stone'],['town/Holz','wood'],['town/Eisen','iron'],['town/Gold','gold'],
    ['town/Jagd/Sammeln A+Jagd/Sammeln B','forage'],['granary/Feldarbeit','farm'],
    ['university/Sicht','buildingSight'],['university/Lebenspunkte','buildingHp'],
    ['university/Tribut','fee'],['university/Bereichseffekt/b  Dock','dockRepair'],
    ['university/Bereichseffekt/b  University','universityWard'],
    ['hospital/Angriff+Lebenspunkte+Lebenspunkte','citizenCombat'],
    ['hospital/Bewegung','citizenSpeed'],['hospital/Bevölkerungsgrenze','population'],
    ['hospital/Bereichseffekt/b  Hospital','healing'],
    ['temple/Bereichseffekt/b  Temple','templeWard'],['temple/Aufladung','conversionCooldown'],
    ['temple/Lebenspunkte/Prophet','prophetHp'],['temple/Lebenspunkte/Priest','priestHp'],
    ['temple/Bewegung/Prophet','prophetSpeed'],['temple/Bewegung/Priest','priestSpeed'],
    ['temple/Reichweite/Prophet','prophetRange'],['temple/Reichweite/Priest','conversionRange'],
    ['temple/Priester bekehren','conversionTarget'],['temple/Gebäude bekehren','conversionTarget'],
  ])
  const entries=rows('EE-Forschung','').filter(r=>r.Hinweis!=='Sonderfall')
  const actions=rows('Forschungsfolgen'),remaining=new Set(reference.keys())
  const research=new Map(),keys=new Set()
  assert.equal(entries.length,88)
  for(const entry of entries){
    const site=buildings.get(entry.Zuordnungen.split(' | ')[0])
    const matches=actions.filter(r=>r.Forschung===entry.Kennung)
    assert.ok(matches.length&&matches.every(r=>r.Epoche===entry.Block&&r.Schluessel===matches[0].Schluessel))
    const id=matches[0].Schluessel
    assert.ok(!keys.has(id)&&!research.has(entry.Kennung))
    keys.add(id)
    const fields=matches.filter(r=>r.Aktion==='Attribut')
    const signature=fields.map(r=>r.Attribut).sort().join('+')
    const targeted=signature==='Bereichseffekt'||(site==='temple'&&['Lebenspunkte','Bewegung','Reichweite'].includes(signature))
    const effect=field.get(site+'/'+signature+(targeted?'/'+fields[0].Zielgebiet:''))
    const key=[site,effect,+entry.Block].join('/')
    assert.ok(remaining.delete(key),'Missing or duplicate EE reference '+key)
    research.set(entry.Kennung,{site,effect,epoch:+entry.Block,id})
  }
  assert.equal(remaining.size,0)
  assert.ok(actions.every(r=>research.has(r.Forschung)&&['Attribut','Freischaltung'].includes(r.Aktion)))
  const links=actions.filter(r=>r.Aktion==='Freischaltung')
  assert.equal(links.length,63)
  for(const link of links){
    const from=research.get(link.Forschung),to=research.get(link.Zieltechnik)
    assert.ok(to&&from.epoch<to.epoch&&from.site===to.site&&from.effect===to.effect&&!to.requires)
    to.requires=from.id
  }
  validateTiers([...research.values()],14)
  for(const row of research.values()){
    const earlier=[...research.values()].filter(r=>r.site===row.site&&r.effect===row.effect&&r.epoch<row.epoch)
    // The two conversion target permissions are independent in these tables.
    const expected=row.effect==='conversionTarget'?undefined:earlier.sort((a,b)=>b.epoch-a.epoch)[0]?.id
    assert.equal(row.requires,expected,row.effect)
  }
  console.log('EE local research',research.size,'stages,',links.length,'unlock edges,',actions.length-links.length,'attribute rows')
  const changes=rows('Typwechsel')
  const objects=new Map(rows('Kampf').map(r=>[Number(r.ObjektID),r.Objekt]))
  assert.equal(changes.length,157,'Unexpected number of type changes')
  assert.equal(new Set(changes.map(r=>JSON.stringify([r.Alt,r.Neu]))).size,156)
  const names=new Map(ee.units.map(u=>[u.id,objects.get(u.object)]))
  const matched=new Set()
  for(const [units,description] of [[land,'with a land unit pair'],[fleet,'including frigates'],[ferries,'including transports'],
    [subs,'including submarines'],[fighters,'including fighters']]){
    for(const unit of units){
      const from=names.get(unit.previous),to=names.get(unit.id)
      assert.ok(from&&to,'Missing combat object for '+unit.id)
      const hits=changes.filter(r=>r.Alt===from&&r.Neu===to)
      assert.ok(hits.length,'Missing reference edge for '+unit.id)
      for(const row of hits)matched.add(row)
    }
    console.log('EE reference rows',description,matched.size,'of',changes.length)
  }
  let previous=names.get('boat')
  for(const hull of ee.refits){
    const target=objects.get(hull.object)
    const hits=changes.filter(row=>row.Alt===previous&&row.Neu===target)
    assert.ok(previous&&target&&hits.length,'Missing reference edge for fishing boat')
    for(const row of hits)matched.add(row)
    previous=target
  }
  console.log('EE reference rows including fishing refits',matched.size,'of',changes.length)
  // Air defence is a different family even when the same purchase triggers it.
  const fortChain=rows('EE-Upgrades','').filter(r=>r.Typcode==='7'&&
    r.Zuordnungen==='b  Town Center | b  Capitol'&&/tower/i.test(r.Kennung))
  assert.equal(fortChain.length,upgradesByRank.length)
  for(const [i,entry] of fortChain.entries()){
    const stage=upgradesByRank[i]
    assert.equal(stage.epoch,+entry.Block)
    const hits=changes.filter(row=>row.Ausloeser===entry.Kennung&&/^b  (Guard Tower|Gate|Wall) - /.test(row.Alt))
    assert.equal(hits.length,i===0?1:3,'Unexpected number of type changes for '+stage.id)
    for(const row of hits)matched.add(row)
  }
  console.log('EE reference rows including fort upgrades',matched.size,'of',changes.length)
}else console.log('EE private type-change table not checked (use --local)')
