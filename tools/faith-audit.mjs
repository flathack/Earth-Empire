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
  ['Bereichseffekt/b  Temple','templeWard'],['Aufladung','conversionCooldown'],
  ['Priester bekehren','conversionTarget1'],['Gebäude bekehren','conversionTarget2'],
])
function matches(row,cost,ticks){
  return +row.Nahrung===0&&+row.Holz===cost.wood&&+row.Stein===(cost.stone??0)&&
    +row.Gold===(cost.gold??0)&&+row.Eisen===0&&+row.Zeit_roh===500*ticks
}
export function auditTemple(costs,actions,sites,areas){
  const names=new Map()
  let prices=0,radii=0,links=0
  for(const entry of costs){
    if(entry.Hinweis==='Sonderfall'||entry.Zuordnungen.split(' | ')[0]!=='b  Temple')continue
    const rows=actions.filter(r=>r.Forschung===entry.Kennung&&r.Aktion==='Attribut')
    assert.equal(rows.length,1,'expected one attribute per temple stage')
    const [row]=rows
    const key=effects.get(row.Attribut+'/'+row.Zielgebiet)??effects.get(row.Attribut)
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
  for(const t of templeResearch){
    const from=actions.filter(r=>r.Aktion==='Freischaltung'&&r.Zieltechnik===names.get(t.id))
    assert.equal(from.length,t.requires?1:0,t.id)
    if(t.requires)assert.ok(from[0].Forschung===names.get(t.requires),t.id)
    links+=from.length
  }
  const temple=sites.find(b=>b.Kennung==='b  Temple')
  assert.ok(temple,'missing temple building')
  const b=buildings.temple
  return {stages:names.size,links,prices,radii,building:+temple.Block===1&&+temple.LP===b.hp&&matches(temple,b,b.ticks)}
}
