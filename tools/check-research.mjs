import {isFort} from '../web/forts.js'
import {specialists} from '../web/faith.js'
import {spaceDockResearch} from '../web/medicine.js'
import {auditTemple} from './faith-audit.mjs'
import {auditMedicine} from './medicine-audit.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {structureID} from '../src/damage.js'
import {buildingHealth,isBuilding,scaledHealth,sightBonus,sightRadius} from '../web/building-stats.js'
import {wonderTypes,isWonder} from '../web/wonders.js'
import {buildings} from '../web/construction.js'
import {tributeQuote,resources as stocks} from '../web/tribute.js'
import {kernel} from '../web/kernel.js'
import {technologies as allTechnologies} from '../web/research.js'
// Hospital, temple and fort upgrades have separate checks below.
const technologies=allTechnologies.filter(t=>t.site!=='hospital'&&t.site!=='temple'&&!t.fortRank)
const resources={'Jagd/Sammeln A':'forage',Holz:'wood',Feldarbeit:'farm',Eisen:'iron',Gold:'gold',Stein:'stone',Tribut:'tribute'}
function read(filename){
  const url=new URL('../local/recherche/'+filename+'.csv',import.meta.url)
  const [head,...lines]=readFileSync(url,'utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
  const fields=head.split(';')
  return lines.map(line=>{
    const row=line.split(';')
    assert.equal(row.length,fields.length)
    return Object.fromEntries(fields.map((f,i)=>[f,row[i]]))
  })
}
// The numeric research key avoids relying on translated or misspelled names.
const dockKeys={cofferdam:5088,dryDock:8077,divingGear:11045}
const structureKeys={oilLamp:3055,lantern:6003,gasLamp:9012,pulley:4059,concrete:8013,buildingCodes:12005}
const wardKeys={philosophy:4006,lawSchools:6002,scientificMethod:8012,civilLiberty:10000,digitalLibrary:13005}
const buildingKeys={...structureKeys,...dockKeys,...wardKeys}
function checkGroups(profile){
  const groups=new Map(read(profile+'/Gruppen').map(g=>[+g.ID,g]))
  const types=[...Object.keys(buildings),'town','capital']
  for(const type of types)assert.ok(isBuilding(type),type+' missing from building bonuses')
  assert.ok(!isBuilding('villager'))
  const result=new Map()
  for(const root of [8,50,132]){
    // F172 links successive blocks of eight object IDs. A -1 in the middle
    // of the object list is an unused slot, not the end of the chain.
    const seen=new Set(),objects=new Set()
    for(let id=root;id!==-1;){
      const group=groups.get(id)
      assert.ok(group&&!seen.has(id),profile+' invalid building group '+id)
      seen.add(id)
      for(const field of group.Objektfelder.split('|')){
        const object=Number(field)
        if(object>=0)objects.add(object)
      }
      id=Number(group.F172)
    }
    for(const type of types){
      if(isFort(type)){
        assert.ok(structureID(profile,type)>0xffff)
        assert.ok(!objects.has(structureID(profile,type)))
        continue
      }
      assert.equal(objects.has(structureID(profile,type)),['navalYard','airfield'].includes(type)?root===50:isWonder(type)===(root===132),profile+' group '+root+' '+type)
    }
    assert.ok(!objects.has(structureID(profile,'villager')))
    result.set(root,groups.get(root).Name)
  }
  return result
}

for(const profile of ['EE','AoC']){
  const objects=read(profile+'-Objekte')
  const clergy=[['priest','Priest'],['prophet','Prophet']]
  if(profile==='AoC')clergy.push(['priest','Emissary'])
  for(const [role,name] of clergy){
    const rows=objects.filter(r=>r.Objekt===name&&r.Zuordnungen.split(' | ')[0]==='b  Temple')
    assert.equal(rows.length,1,role)
    const [row]=rows
    const {price,ticks}=specialists[role]
    assert.deepEqual([row.Block,row.Nahrung,row.Holz,row.Stein,row.Gold,row.Eisen,row.Zeit_roh,row.LP].map(Number),
      [1,price.food,0,0,price.gold,0,ticks*500,kernel.faith_hp(role==='prophet',0)],profile+' '+role)
  }
  const costs=read(profile+'-Forschung')
  const effects=read(profile+'/Forschungsfolgen')
  if(profile==='AoC'){
    const swap=read(profile+'/Typwechsel').filter(row=>row.Neu==='Emissary')
    assert.deepEqual(swap.map(row=>row.Alt),['Priest'])
    const activation=costs.find(row=>row.Kennung===swap[0].Ausloeser)
    assert.deepEqual([+activation.Block,+activation.Bis_roh],[1,15])
    const shared=effects.filter(row=>row.Aktion==='Attribut'&&row.Zielgebiet==='Emissary')
    assert.equal(shared.length,15)
    for(let rank=1;rank<=5;rank++)assert.equal(!!kernel.priest_hp_stage(1,rank),
      rank<=shared.filter(row=>row.Attribut==='Lebenspunkte').length)
    console.log('AoC Emissary replacement and 15 shared research effects verified')
  }
  const areas=new Map(read(profile+'/Bereiche').map(area=>[+area.ID,area]))
  // AoC has one additional space repair entry at the hospital (#83).
  // Keep the 18 shared lines strict and reject any unknown extra stage.
  const space=costs.filter(c=>+c.Block===15&&c.Zuordnungen.split(' | ')[0]==='b  Hospital'&&c.Hinweis!=='Sonderfall')
  assert.equal(space.length,profile==='AoC'?1:0)
  if(space.length){
    const attrs=effects.filter(e=>e.Forschung===space[0].Kennung&&e.Aktion==='Attribut')
    assert.deepEqual(attrs.map(a=>a.Zielgebiet),['Space Dock Repair'])
    const tech=spaceDockResearch[0]
    assert.equal(tech.site,'hospital')
    assert.equal(+space[0].Block,tech.epoch)
    assert.deepEqual([space[0].Nahrung,space[0].Holz,space[0].Stein,space[0].Gold,space[0].Eisen,space[0].Zeit_roh].map(Number),
      [tech.price.food??0,tech.price.wood??0,tech.price.stone??0,tech.price.gold??0,tech.price.iron??0,tech.ticks*500])
  }
  const matches=auditMedicine(costs.filter(c=>!space.includes(c)),effects,read(profile+'-Bauten'),[...areas.values()])
  assert.deepEqual(matches,{prices:18,population:4,radii:4,hpTargets:2,building:true})
  console.log(profile,'hospital matches',matches,'pending space repair',space.length)
  const temple=auditTemple(costs,effects,read(profile+'-Bauten'),[...areas.values()],profile)
  const stages=profile==='AoC'?30:28
  assert.deepEqual(temple,{stages,links:stages-10,prices:stages,radii:4,building:true})
  assert.equal(kernel.temple_radius(0),+areas.get(8).Radius_roh,profile+' base temple radius')
  console.log(profile,'temple matches',temple)
  assert.equal(kernel.ward_radius(0),+areas.get(9).Radius_roh,profile+' base university radius')
  const groups=checkGroups(profile)
  const combat=read(profile+'/Kampf')
  const works=read(profile+'-Bauten')
  for(const type of ['navalYard','airfield']){
    const object=combat.find(r=>+r.ObjektID===structureID(profile,type))
    const site=works.find(r=>r.Objekt===object.Objekt)
    const spec=buildings[type]
    assert.deepEqual([+site.Block,+site.Holz,+site.Nahrung,+site.Stein,+site.Gold,+site.Eisen,+site.Zeit_roh,+site.LP,+object.LP,+object.FamilieID,+object.Sicht],
      [10,spec.wood,0,0,0,0,spec.ticks*500,spec.hp,spec.hp,3,sightRadius(type,5)],type)
    assert.equal(buildingHealth(type,{tech:['pulley','concrete']}),spec.hp,type)
    assert.equal(buildingHealth(type,{tech:['buildingCodes']}),spec.hp*1.5,type)
    assert.equal(buildingHealth(type,{tech:Object.keys(structureKeys)}),spec.hp*1.5,type)
  }
  for(const type of wonderTypes){
    const object=combat.find(r=>+r.ObjektID===structureID(profile,type))
    const row=works.find(r=>r.Objekt===object.Objekt)
    const b=buildings[type],upgraded={tech:Object.keys(structureKeys)}
    assert.deepEqual([+row.Holz,+row.Stein,+row.Gold,+row.Eisen,+row.Zeit_roh,+row.LP,+object.LP,+object.FamilieID],
      [b.wood,b.stone,b.gold??0,b.iron??0,b.ticks*500,b.hp,b.hp,3],type)
    assert.equal(buildingHealth(type,upgraded),b.hp)
    assert.equal(sightRadius(type,sightBonus(upgraded)),sightRadius(type))
  }
  console.log(profile,'six wonder costs, times, HP, object groups and research exclusions verified')
  const links=read(profile+'/Techniklinks')
  // Upgrade purchases are stored separately from attribute research.
  const fortStages=allTechnologies.filter(t=>t.fortRank&&t.epoch<=(profile==='EE'?14:15))
  const upgrades=read(profile+'-Upgrades').filter(r=>r.Typcode==='7'&&
    r.Zuordnungen==='b  Town Center | b  Capitol'&&/tower/i.test(r.Kennung))
  assert.equal(upgrades.length,profile==='EE'?6:7)
  assert.equal(fortStages.length,upgrades.length)
  let previous=''
  for(const [i,row] of upgrades.entries()){
    const stage=fortStages[i]
    const link=links.find(r=>r.ID===row.ID&&r.Typ==='7')
    assert.equal(link.Querverweise,previous)
    assert.equal(link.Name,row.Kennung)
    assert.equal(stage.requires,fortStages[i-1]?.id)
    assert.deepEqual([stage.fortRank,stage.site,stage.epoch,stage.price,stage.ticks*500],
      [i+1,'town',+row.Block,{stone:+row.Stein},+row.Zeit_roh],stage.id)
    previous=link.Schluessel
  }
  console.log(profile,fortStages.length,'fort upgrades verified')
  const chains=read(profile+'/Effektketten')
  const attr=effects.filter(row=>row.Aktion==='Attribut'&&
    (Object.hasOwn(resources,row.Attribut)||Object.values(buildingKeys).includes(+row.Schluessel)))
  assert.equal(technologies.length,attr.length)
  for(const id of Object.keys(buildingKeys))assert.ok(technologies.some(t=>t.id===id),id)
  const names=new Map()
  for(const tech of technologies){
    const key=buildingKeys[tech.id]
    const hits=attr.filter(row=>Number(row.Epoche)===tech.epoch&&
      (key?+row.Schluessel===key:resources[row.Attribut]===(tech.resource??'tribute')))
    assert.equal(hits.length,1,tech.id)
    const [row]=hits
    names.set(tech.id,row.Forschung)
    const cost=costs.find(c=>c.Kennung===row.Forschung)
    assert.ok(cost,tech.id)
    assert.deepEqual([tech.price.food??0,tech.price.wood??0,tech.price.stone??0,tech.price.gold??0,tech.price.iron??0,tech.ticks*500],
      [cost.Nahrung,cost.Holz,cost.Stein,cost.Gold,cost.Eisen,cost.Zeit_roh].map(Number),tech.id)
    if(key){
      const link=links.find(r=>+r.Schluessel===key)
      assert.ok(link,tech.id)
      assert.equal(link.ID,cost.ID,tech.id)
      assert.equal(tech.site,'university',tech.id)
      assert.equal(cost.Zuordnungen,'b  University',tech.id)
      assert.equal(+cost.Block,tech.epoch,tech.id)
      assert.equal(link.Querverweise,tech.requires?String(buildingKeys[tech.requires]):'',tech.id)
      if(tech.requires)assert.ok(effects.some(e=>e.Aktion==='Freischaltung'&&
        +e.Schluessel===buildingKeys[tech.requires]&&e.Zieltechnik===row.Forschung),tech.id)
      const effect=chains.find(e=>e.EventID===link.EventID&&e.Aktion==='Attribut')
      assert.ok(effect,tech.id)
      if(Object.hasOwn(wardKeys,tech.id)){
        const level=Object.keys(wardKeys).indexOf(tech.id)+1
        assert.equal(+effect.QuelleID,structureID(profile,'university'),tech.id)
        assert.equal(+effect.AttributCode,40,tech.id)
        assert.equal(+effect.F56,20+level,tech.id)
        const area=areas.get(+effect.F56)
        assert.equal(area.Name,row.Wirkbereich,tech.id)
        assert.equal(tech.universityWard,+area.Radius_roh,tech.id)
        assert.equal(kernel.ward_radius(level),+area.Radius_roh,tech.id)
        continue
      }
      if(tech.dockRepair){
        const level=Object.keys(dockKeys).indexOf(tech.id)+1
        assert.equal(+effect.QuelleID,structureID(profile,'dock'))
        assert.equal(+effect.AttributCode,40)
        assert.equal(+effect.F56,39+level)
        for(const [id,n] of [[32,0],[+effect.F56,level]]){
          const area=areas.get(id)
          assert.equal(+area.Radius_roh,kernel.shipyard_radius())
          assert.equal(+area.F140,kernel.shipyard_rate(n))
          if(n)assert.equal(area.Name,row.Wirkbereich)
        }
        assert.equal(tech.dockRepair,kernel.shipyard_rate(level))
        continue
      }
      const root=tech.id==='buildingCodes'?50:8
      assert.equal(+effect.GruppeID,root,tech.id)
      assert.equal(row.Zielgebiet,groups.get(root),tech.id)
      assert.notEqual(tech.buildingSight===undefined,tech.buildingHp===undefined,tech.id)
      const values=tech.buildingSight?['Sicht',tech.buildingSight,0]:['Lebenspunkte',0,tech.buildingHp/100]
      for(const source of [row,effect]){
        assert.deepEqual([source.Attribut,+source.WertA,+source.WertB],values,tech.id)
      }
      continue
    }
    if(tech.site==='university'){
      assert.ok(cost.Zuordnungen.includes('University'))
      assert.equal(tech.fee/100,Number(row.WertB))
      continue
    }
    if(tech.resource==='forage'){
      const pair=chains.filter(e=>e.Technik===row.Forschung&&e.Aktion==='Attribut')
      assert.deepEqual(pair.map(e=>+e.AttributCode).sort(),[31,32],tech.id)
      assert.ok(pair.every(e=>+e.GruppeID===92&&+e.WertA===0&&+e.WertB===-tech.percent/100),tech.id)
      assert.ok(cost.Zuordnungen.includes('Capitol'),tech.id)
    }
    assert.equal(tech.percent/100,-Number(row.WertB),tech.id)
    assert.ok(cost.Zuordnungen.includes(tech.site==='town'?'Town Center':'Granary'),tech.id)
    if(tech.requires)assert.ok(effects.some(effect=>effect.Aktion==='Freischaltung'&&
      effect.Forschung===names.get(tech.requires)&&effect.Zieltechnik===row.Forschung),tech.id)
  }
  const u=read(profile+'-Bauten').find(r=>r.Kennung==='b  University')
  assert.deepEqual(buildings.university,{wood:+u.Holz,stone:+u.Stein,hp:+u.LP,ticks:+u.Zeit_roh/500})
  assert.equal(+u.Block,3)
  console.log(profile,attr.length,'technologies and university verified')
}

// Cross-check every original field independently of its display ordering.
const probes=read('Tribut')
assert.equal(probes.length,120)
for(const profile of ['EE','AoC'])for(const law of [false,true]){
  const player={tech:law?['commercialLaw']:[]}
  const matching=probes.filter(r=>r.Profil===profile&&r.Technik===(law?'Commercial Law':'Basis'))
  for(const amount of [100,200,300,500,1000,10000]){
    const rows=matching.filter(r=>+r.Betrag===amount)
    assert.deepEqual(rows.map(r=>+r.Ressourcenfeld).sort(),[2,3,4,5,6])
    for(const key of stocks){
      const quote=tributeQuote([{to:1,[key]:amount}],player)
      for(const row of rows){
        assert.equal(quote.fee[key],+row.Gebühr)
        assert.equal(quote.total[key],+row.Gesamt)
      }
    }
  }
}
console.log(probes.length,'tribute cost probes verified')

// Compare numerical outputs of the two isolated gameplay routines. The
// absolute river sight radius is provisional, so compare the deltas only.
const measurements=read('Gebaeudeforschung-mit-Hafen')
const unique=new Set()
for(const profile of ['EE','AoC']){
  const links=read(profile+'/Techniklinks')
  const rows=measurements.filter(m=>m.Profil===profile)
  // The original probe explicitly selected these ten IDs in both profiles.
  // Never infer mandatory coverage from whichever rows survived export.
  const required=new Set([34,35,36,37,41,42,43,52,54,60])
  const missing=[]
  for(const type of [...Object.keys(buildings),'town','capital']){
    // Group 132 is audited above. These technologies target only 8 and 50.
    if(isWonder(type)||isFort(type))continue
    const object=structureID(profile,type)
    if(!required.delete(object)&&!rows.some(m=>+m.ObjektID===object)){
      missing.push(type)
      continue
    }
    const p={tech:[]}
    for(const [id,key] of Object.entries(structureKeys)){
      const name=links.find(r=>+r.Schluessel===key).Name
      const samples=rows.filter(m=>+m.ObjektID===object&&m.Technik===name)
      const sight=technologies.find(t=>t.id===id).buildingSight
      assert.equal(samples.length,sight?1:6,profile+' '+type+' '+id)
      const stat=()=>sight?sightRadius(type,sightBonus(p)):buildingHealth(type,p)
      const old=stat()
      p.tech.push(id)
      const next=stat()
      for(const row of samples){
        const label=[profile,type,id,row.LP_vorher].join('/')
        assert.ok(!unique.has(label),label)
        unique.add(label)
        assert.equal(row.Attribut,sight?'Sicht':'LP',label)
        if(sight)assert.equal(next-old,row.Neu-row.Alt,label)
        else{
          assert.equal(old,+row.Alt,label)
          assert.equal(next,+row.Neu,label)
          assert.equal(scaledHealth(+row.LP_vorher,old,next),+row.LP_nachher,label)
        }
      }
    }
  }
  assert.deepEqual([...required],[],profile+' missing mandatory building types')
  if(missing.length)console.log(profile,'no runtime building probes for',missing.join(', '))
}
assert.equal(unique.size,measurements.length)
console.log(unique.size,'building research probes verified')
