// Private check against local tables. Report only aggregate counts.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {kernel} from '../web/kernel.js'

function rows(name){
  const [header,...lines]=readFileSync(new URL('../local/recherche/'+name+'.csv',import.meta.url),'utf8')
    .trim().split(/\r?\n/).map(line=>line.split(';'))
  return lines.map(line=>Object.fromEntries(header.map((k,i)=>[k,line[i]])))
}

function one(list,match,label){
  const found=list.filter(match)
  assert.equal(found.length,1,label)
  return found[0]
}

function checkJob(job,base,epoch){
  assert.equal(job.Zuordnungen,base)
  assert.equal(+job.Block,epoch)
  assert.equal(+job.Gold,+job.Eisen)
  assert.deepEqual([+job.Holz,+job.Nahrung,+job.Stein],[0,0,0])
  return [+job.Gold,job.Zeit_roh/500]
}

for(const profile of ['EE','AoC']){
  const combat=rows(profile+'/Kampf'),training=rows(profile+'-Objekte')
  const upgrades=rows(profile+'-Upgrades'),changes=rows(profile+'/Typwechsel')
  const base=one(combat,r=>r.Objekt==='b  Airport',profile+' airport')
  const build=one(rows(profile+'-Bauten'),r=>r.Objekt===base.Objekt,profile+' airport construction')
  assert.equal(+build.LP,+base.LP)
  assert.equal(+build.Block,+base.Epoche_roh)
  assert.deepEqual([+build.Nahrung,+build.Stein,+build.Gold,+build.Eisen],[0,0,0,0])
  // Hangar capacity comes from Manual.pdf, printed page 116.
  assert.deepEqual(Array.from({length:7},(_,i)=>kernel.airfield_stat(i)),
    [+base.ObjektID,+base.Epoche_roh,+base.LP,+build.Holz,build.Zeit_roh/500,+base.Sicht,15],profile+' airport')

  // Two consecutive fighters share an epoch. Follow the actual refit links.
  // The expansion's space fighter belongs to a different family.
  const fighters=combat.filter(r=>+r.FamilieID===5&&r.Objekt.startsWith('a Fighter'))
  assert.equal(fighters.length,6)
  const links=changes.filter(c=>fighters.some(f=>f.Objekt===c.Alt))
  assert.equal(links.length,5)
  let plane=one(fighters,r=>!links.some(c=>c.Neu===r.Objekt),profile+' first fighter')
  const visited=new Set()
  for(let level=0;level<fighters.length;level++){
    const label=profile+' fighter '+level
    let link,refit=[0,0]
    if(level){
      link=one(links,c=>c.Alt===plane.Objekt,label+' predecessor')
      plane=one(fighters,r=>r.Objekt===link.Neu,label+' successor')
      const upgrade=one(upgrades,u=>u.Kennung===link.Ausloeser,label+' upgrade')
      refit=checkJob(upgrade,base.Objekt,+plane.Epoche_roh)
    }
    assert.ok(!visited.has(plane.ObjektID),label)
    visited.add(plane.ObjektID)
    const train=one(training,r=>r.Objekt===plane.Objekt,label+' training')
    if(link)assert.equal(link.Zieltechnik,train.Kennung)
    assert.equal(+train.LP,+plane.LP)
    assert.equal(+train.Angriff_roh,+plane.Angriff)
    assert.equal(+plane.Angriffsklasse,12)
    assert.equal(+plane.Waffencode,5)
    assert.equal(+plane.Schutz200,+plane.Schutz204)
    assert.deepEqual(Array.from({length:13},(_,i)=>kernel.fighter_stat(level,i)),[
      +plane.ObjektID,+plane.Epoche_roh,+plane.LP,+plane.Angriff,+plane.Reichweite,+plane.Sicht,
      2*plane.Intervall_roh,Math.round(100*plane.Tempo_roh),+plane.Schutz200,
      ...checkJob(train,base.Objekt,+plane.Epoche_roh),...refit
    ],label)
  }
  const families=rows(profile+'/Familienmatrix'),expansion=profile==='AoC'
  for(const row of families){
    assert.equal(kernel.damage_percent(12,+row.ZielID,0,false,expansion),+row.K12,profile+' target '+row.ZielID)
  }
  const incoming=one(families,row=>+row.ZielID===5,profile+' aircraft family')
  const classes=Object.keys(incoming).filter(k=>/^K\d+$/.test(k))
  for(const key of classes){
    assert.equal(kernel.damage_percent(+key.slice(1),5,+plane.ObjektID,false,expansion),+incoming[key],profile+' '+key)
  }
  console.log(profile,'1 airfield,',visited.size,'fighters,',links.length,'refits,',
    families.length,'targets,',classes.length,'incoming classes')
}
