import assert from 'node:assert/strict'
import {medicalResearch} from '../web/medicine.js'
import {buildings} from '../web/construction.js'
import {kernel} from '../web/kernel.js'

const signatures=new Map([
  ['Angriff+Lebenspunkte+Lebenspunkte','citizenCombat'],
  ['Bewegung','citizenSpeed'],['Bevölkerungsgrenze','population'],['Bereichseffekt','healing'],
])
const samePrice=(row,price,ticks)=>[row.Nahrung,row.Holz,row.Stein,row.Gold,row.Eisen,row.Zeit_roh]
  .map(Number).every((n,i)=>n===([price.food,price.wood,price.stone,price.gold,price.iron,ticks*500][i]??0))

// Raw B coefficients are evidence for the comparison only. The runtime
// formula and stacking still need controlled measurements.
const hpCoefficients=new Map([
  ['Citizens 1',[.7,.7,.7,.7,1,1]],
  ['Domestic Wolf',[.7,.7,.7,.7,1.29,1]],
])

function checkEffect(tech,attrs,attribute,target,a,b){
  const row=attrs.find(e=>e.Attribut===attribute&&e.Zielgebiet===target)
  const label=[tech.id,attribute,target].join(' ')
  assert.ok(row,label)
  for(const [field,value] of [['WertA',a],['WertB',b]]){
    assert.ok(String(row[field]??'').trim(),label+' missing '+field)
    assert.equal(+row[field],value,label+' '+field)
  }
}

// Verify the known research graph strictly. Count agreements for provisional
// scenario parameters separately, without publishing any original records.
export function auditMedicine(costs,effects,sites,areas){
  const entries=costs.filter(c=>c.Hinweis!=='Sonderfall'&&c.Zuordnungen.split(' | ')[0]==='b  Hospital')
  const ids=new Map()
  const matches={prices:0,population:0,radii:0}
  for(const entry of entries){
    const attrs=effects.filter(e=>e.Forschung===entry.Kennung&&e.Aktion==='Attribut')
    const line=signatures.get(attrs.map(a=>a.Attribut).sort().join('+'))
    const tech=medicalResearch.find(t=>t[line]&&t.epoch===+entry.Block)
    assert.ok(tech&&!ids.has(tech.id),'unexpected hospital stage at epoch '+entry.Block)
    ids.set(tech.id,entry.Kennung)
    if(samePrice(entry,tech.price,tech.ticks))matches.prices++
    if(tech.population){
      assert.equal(attrs[0].Zielgebiet,'',tech.id)
      if(+attrs[0].WertA===5&&+attrs[0].WertB===0)matches.population++
    }
    if(tech.citizenSpeed){
      checkEffect(tech,attrs,'Bewegung','Citizens 1',.05,0)
      const delta=kernel.medical_speed(tech.citizenSpeed)-kernel.medical_speed(tech.citizenSpeed-1)
      assert.ok(Math.abs(delta-.05*kernel.medical_speed(0))<1e-12,tech.id)
    }
    if(tech.citizenCombat){
      const rank=tech.citizenCombat
      checkEffect(tech,attrs,'Angriff','Citizens 2',kernel.medical_attack(rank)-kernel.medical_attack(rank-1),0)
      for(const [target,coefficients] of hpCoefficients){
        checkEffect(tech,attrs,'Lebenspunkte',target,0,coefficients[rank-1])
      }
    }
    if(tech.healing){
      checkEffect(tech,attrs,'Bereichseffekt','b  Hospital',0,0)
      const area=areas.find(a=>a.Name===attrs[0].Wirkbereich)
      assert.equal(+area.F140,kernel.medical_rate(tech.healing),tech.id)
      if(+area.Radius_roh===kernel.medical_radius(tech.healing))matches.radii++
    }
  }
  assert.equal(ids.size,medicalResearch.length)
  for(const tech of medicalResearch){
    const prev=effects.filter(e=>e.Aktion==='Freischaltung'&&e.Zieltechnik===ids.get(tech.id))
    assert.equal(prev.length,tech.requires?1:0,tech.id)
    if(tech.requires)assert.ok(prev[0].Forschung===ids.get(tech.requires),tech.id)
  }
  const site=sites.find(b=>b.Kennung==='b  Hospital')
  assert.ok(site,'missing hospital building')
  const b=buildings.hospital
  return {...matches,hpTargets:hpCoefficients.size,building:+site.Block===3&&+site.LP===b.hp&&samePrice(site,b,b.ticks)}
}
