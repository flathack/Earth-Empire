// Private consistency check. Only aggregate counts go to stdout.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {kernel} from '../web/kernel.js'
import {hunters,hunterOrder} from '../web/submarine.js'
import {targetFamily} from '../src/damage.js'

function rows(name){
  const [header,...lines]=readFileSync(new URL('../local/recherche/'+name+'.csv',import.meta.url),'utf8')
    .trim().split(/\r?\n/).map(line=>line.split(';'))
  return lines.map(line=>Object.fromEntries(header.map((k,i)=>[k,line[i]])))
}
for(const profile of ['EE','AoC']){
  const combat=rows(profile+'/Kampf'),training=rows(profile+'-Objekte')
  const upgrades=rows(profile+'-Upgrades'),changes=rows(profile+'/Typwechsel')
  const family=rows(profile+'/Familienmatrix')
  const units=combat.filter(row=>+row.Angriffsklasse===18).sort((a,b)=>a.Epoche_roh-b.Epoche_roh)
  assert.equal(units.length,hunters.length)
  for(const [level,row] of units.entries()){
    const sub=hunters[level]
    assert.deepEqual(sub,{object:+row.ObjektID,epoch:+row.Epoche_roh,hp:+row.LP,attack:+row.Angriff,
      range:+row.Reichweite,sight:+row.Sicht,armor:+row.Schutz200,reload:2*row.Intervall_roh,speed:100*row.Tempo_roh})
    assert.equal(+row.Schutz204,sub.armor)
    assert.equal(+row.F216,0)
    assert.equal(+row.Waffencode,5)
    assert.equal(targetFamily(sub.object),+row.FamilieID)
    const train=training.find(t=>t.Objekt===row.Objekt)
    function check(refit,source){
      const job=hunterOrder(profile,sub.epoch,level-Number(refit),refit)
      assert.equal(job.object,sub.object)
      assert.deepEqual(job.price,{wood:+source.Holz,iron:+source.Eisen})
      assert.equal(job.ticks,source.Zeit_roh/500)
      assert.equal(+source.Block,sub.epoch)
      assert.equal(source.Zuordnungen,train.Zuordnungen)
    }
    check(false,train)
    if(level){
      const link=changes.find(c=>c.Alt===units[level-1].Objekt&&c.Neu===row.Objekt)
      assert.equal(link.Zieltechnik,train.Kennung)
      check(true,upgrades.find(u=>u.Kennung===link.Ausloeser))
    }
  }
  for(const row of family)assert.equal(kernel.damage_percent(18,+row.ZielID,0,false,profile==='AoC'),+row.K18)
  const incoming=family.find(row=>+row.ZielID===7)
  const classes=Object.keys(incoming).filter(k=>/^K\d+$/.test(k))
  for(const key of classes)assert.equal(kernel.damage_percent(+key.slice(1),7,250,false,profile==='AoC'),+incoming[key],profile+' '+key)
  console.log(profile,units.length,'hulls, 2 refits,',family.length,'targets,',classes.length,'incoming classes')
}
