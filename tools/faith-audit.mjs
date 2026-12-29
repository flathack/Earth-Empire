import assert from 'node:assert/strict'
import {templeResearch} from '../web/faith.js'
import {buildings} from '../web/construction.js'
import {kernel} from '../web/kernel.js'

// Match the target as well as the attribute. Priest and prophet upgrades can
// share an age. The two conversion permissions have separate source rows.
const effects=new Map([
  ['Lebenspunkte/Prophet','prophetHp'],['Lebenspunkte/Priest','priestHp'],
  ['Bewegung/Prophet','prophetSpeed'],['Bewegung/Priest','priestSpeed'],
  ['Reichweite/Prophet','prophetRange'],['Reichweite/Priest','conversionRange'],
  ['Bereichseffekt/b  Temple','templeWard'],['Aufladung/Priest','conversionCooldown'],
  ['Priester bekehren/Priests','conversionTarget1'],['Gebäude bekehren/Priest','conversionTarget2'],
])
function matches(row,cost,ticks){
  const actual=[row.Nahrung,row.Holz,row.Stein,row.Gold,row.Eisen,row.Zeit_roh]
  const expected=[cost.food,cost.wood,cost.stone,cost.gold,cost.iron,ticks*500]
  return actual.every((value,i)=>String(value??'').trim()!==''&&+value===(expected[i]??0))
}

// AoC extends common priest effects to emissaries. Conversion permissions
// apply to the priest tower as well. Require exact targets and equal effects.
function primaryEffect(rows,profile){
  const keyOf=r=>effects.get(r.Attribut+'/'+r.Zielgebiet)
  const primary=rows.filter(keyOf)
  assert.equal(primary.length,1,'expected one primary target per temple stage')
  const [row]=primary
  const targets=[row.Zielgebiet]
  if(profile==='AoC'&&['Priest','Priests'].includes(row.Zielgebiet)){
    targets.push('Emissary')
    if(keyOf(row).startsWith('conversionTarget'))targets.push('b  Priest Tower')
  }
  assert.deepEqual(rows.map(r=>r.Zielgebiet).sort(),targets.sort(),row.Forschung)
  for(const extra of rows){
    if(extra===row)continue
    for(const field of ['Attribut','WertA','WertB','Wirkbereich']){
      assert.equal(extra[field],row[field],row.Forschung+' '+field)
    }
  }
  return [row,keyOf(row)]
}

// Epoch XV adds two successors to shared lines. Keep their prerequisites,
// prices and additional effects distinct from the shared stages.
function checkExpansion(entries,actions,names,profile){
  const pending=new Map()
  if(profile==='AoC'){
    pending.set(names.get('priestHp4'),['priestHp5',[['Lebenspunkte','Priest',0,.7]]])
    pending.set(names.get('prophetHp3'),['prophetHp4',[['Aufladung','Prophet',1,0],['Lebenspunkte','Prophet',0,.6]]])
  }
  assert.equal(entries.length,pending.size,profile+' extra temple stages')
  for(const entry of entries){
    const from=actions.filter(r=>r.Aktion==='Freischaltung'&&r.Zieltechnik===entry.Kennung)
    assert.equal(from.length,1,entry.Kennung)
    const previous=from[0].Forschung
    assert.ok(pending.has(previous),entry.Kennung)
    const [id,expected]=pending.get(previous)
    pending.delete(previous)
    const tech=templeResearch.find(t=>t.id===id)
    assert.equal(tech.epoch,15)
    assert.equal(names.get(tech.requires),previous)
    assert.ok(matches(entry,tech.price,tech.ticks),entry.Kennung)
    names.set(id,entry.Kennung)
    const attrs=actions.filter(r=>r.Forschung===entry.Kennung&&r.Aktion==='Attribut')
    const actual=attrs.map(r=>[r.Attribut,r.Zielgebiet,+r.WertA,+r.WertB])
    assert.deepEqual(actual.sort(),expected,entry.Kennung)
  }
}
export function auditTemple(costs,actions,sites,areas,profile='EE'){
  const names=new Map(),extra=[]
  let prices=0,radii=0,links=0
  for(const entry of costs){
    if(entry.Hinweis==='Sonderfall'||entry.Zuordnungen.split(' | ')[0]!=='b  Temple')continue
    if(+entry.Block===15){extra.push(entry);continue}
    const rows=actions.filter(r=>r.Forschung===entry.Kennung&&r.Aktion==='Attribut')
    const [row,key]=primaryEffect(rows,profile)
    const tech=templeResearch.find(t=>t.epoch===+entry.Block&&(t.id===key||t[key]))
    assert.ok(tech&&!names.has(tech.id),'unexpected temple stage in epoch '+entry.Block)
    names.set(tech.id,entry.Kennung)
    if(matches(entry,tech.price,tech.ticks))prices++
    if(tech.templeWard){
      const area=areas.find(a=>a.Name===row.Wirkbereich)
      if(+area?.Radius_roh===kernel.temple_radius(tech.templeWard))radii++
    }
  }
  assert.equal(names.size,28)
  for(const t of templeResearch.filter(t=>t.epoch<=14)){
    const from=actions.filter(r=>r.Aktion==='Freischaltung'&&r.Zieltechnik===names.get(t.id))
    assert.equal(from.length,t.requires?1:0,t.id)
    if(t.requires)assert.ok(from[0].Forschung===names.get(t.requires),t.id)
    links+=from.length
  }
  checkExpansion(extra,actions,names,profile)
  prices+=extra.length
  links+=extra.length
  const temple=sites.find(b=>b.Kennung==='b  Temple')
  assert.ok(temple,'missing temple building')
  const b=buildings.temple
  return {stages:names.size,links,prices,radii,building:+temple.Block===1&&+temple.LP===b.hp&&matches(temple,b,b.ticks)}
}
