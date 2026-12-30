// Optional private CSV exports. Report aggregate checks only.
import {archery} from '../web/archery.js'
import {roster} from '../web/infantry.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {bonuses,points} from '../web/civilizations.js'
import {kernel} from '../web/kernel.js'

for(const profile of ['EE','AoC']){
  const rows=name=>{
    const url=new URL('../local/recherche/'+profile+'/'+name+'.csv',import.meta.url)
    const [header,...body]=readFileSync(url,'utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
    const fields=header.split(';')
    return body.map(line=>{
      const values=line.split(';')
      return Object.fromEntries(fields.map((field,i)=>[field,values[i]]))
    })
  }
  const speed=bonuses.find(b=>b.key==='speed')
  const check=row=>{
    assert.equal(Number(row.WertA)*100,speed.percent)
    assert.equal(Number(row.WertB)*100,points(1<<speed.id))
  }
  const fields=rows('Bonusfelder').filter(r=>r.Gruppe==='Civ - Citizens'&&r.Slot==='6')
  assert.equal(fields.length,1)
  check(fields[0])
  const picks=rows('Zivilisationen').filter(r=>r.Code==='262')
  assert.equal(picks.length,profile==='EE'?5:6)
  for(const row of picks){
    assert.equal(row.Gruppe,fields[0].Gruppe)
    assert.equal(row.Slot,'6')
    check(row)
  }
  const groups=new Map(rows('Gruppen').map(g=>[g.ID,g]))
  const objects=group=>group.Objektfelder.split('|').map(Number).filter(x=>x>=0)
  if(profile==='AoC')assert.equal(objects(groups.get(groups.get('17').F172)).length,3)
  const expansion=Number(profile==='AoC')
  const fieldsBySlot=[
    ['1','Attack',0,'Angriff',1,2],
    ['2','Health',1,'Lebenspunkte',2,2],
    ['4','Armor',6,'Rüstung',1,0],
    ['5','Range',3,'Reichweite',3,2+expansion],
    ['6','Speed',2,'Tempo',2,1+expansion],
    ['15','Time',null,'Bau-/Ausbildungszeit',expansion,1],
    ['23','Cost',null,'Kosten',expansion,1]
  ]
  const allFields=rows('Bonusfelder'),selections=rows('Zivilisationen')
  for(const [id,group,prefix,size] of [
    ['17','Archers - Foot','archer',5],
    ['18','Cavalry - Ranged','mounted',3]
  ]){
    const members=objects(groups.get(id))
    const targets=archery.filter(unit=>members.includes(unit.object))
    assert.equal(targets.length,size)
    assert.equal(allFields.filter(r=>r.Gruppe===group).length,fieldsBySlot.length)
    for(const [slot,suffix,stat,label,foot,mounted] of fieldsBySlot){
      const bonus=bonuses.find(b=>b.key===prefix+suffix)
      const rowsForSlot=allFields.filter(r=>r.Gruppe===group&&r.Slot===slot)
      assert.equal(rowsForSlot.length,1)
      const [row]=rowsForSlot
      const mask=1<<bonus.id
      assert.equal(Number(row.WertA)*100,bonus.percent)
      assert.equal(Number(row.WertB)*100,points(mask))
      const presets=selections.filter(r=>r.Gruppe===group&&r.Slot===slot)
      const count=id==='17'?foot:mounted
      assert.equal(presets.length,count)
      for(const preset of presets){
        assert.equal(preset.Merkmal,label)
        assert.equal(preset.WertA,row.WertA)
        assert.equal(preset.WertB,row.WertB)
      }
      for(const unit of archery){
        const delta=targets.includes(unit)?bonus.percent:0
        if(stat!==null)assert.equal(kernel.civ_archer_stat(mask,unit.object,stat,100),100+delta)
        else assert.equal(kernel.civ_archer_training(mask,unit.object,slot==='15',100),100-delta)
      }
    }
    console.log(profile,targets.length,group,'checked against',archery.length,'range units')
  }
  const infantry=new Set()
  let group='23'
  for(const id of ['23','21','22','119']){
    assert.equal(group,id)
    const row=groups.get(group)
    for(const object of objects(row))infantry.add(object)
    group=row.F172
  }
  assert.equal(group,'-1')
  const recruits=[...archery,...roster(profile)]
  const covered=recruits.filter(u=>infantry.has(u.object))
  assert.equal(covered.length,18+expansion)
  const rangedFields=allFields.filter(r=>r.Gruppe==='Infantry - Ranged')
  assert.equal(rangedFields.length,7)
  for(const [slot,suffix,stat,label] of fieldsBySlot){
    const row=rangedFields.find(r=>r.Slot===slot)
    const bonus=bonuses.find(b=>b.key==='infantry'+suffix)
    const words=[0,0]
    words[bonus.id>>>5]=2**(bonus.id%32)
    assert.equal(points(words),Number(row.WertB)*100)
    assert.equal(bonus.percent,Number(row.WertA)*100)
    for(const preset of selections.filter(r=>r.Gruppe===row.Gruppe&&r.Slot===slot)){
      assert.equal(preset.Merkmal,label)
      assert.equal(preset.WertA,row.WertA)
      assert.equal(preset.WertB,row.WertB)
    }
    for(const {object} of recruits){
      const delta=infantry.has(object)?bonus.percent:0
      if(stat===null)assert.equal(kernel.civ_troop_training(...words,object,slot==='15',100),100-delta)
      else assert.equal(kernel.civ_troop_stat(...words,object,stat,100),100+delta)
    }
  }
  console.log(profile,covered.length,'ranged infantry checked against',recruits.length,'recruits')
  const citizens=groups.get('39')
  assert.ok([32,480].every(id=>objects(citizens).includes(id)))
  const boats=objects(groups.get(citizens.F172))
  const ids=Array.from({length:5},(_,i)=>kernel.fishing_boat(13,profile==='AoC',i))
  assert.deepEqual(boats,ids)
  console.log(profile,picks.length,'speed presets, 2 citizens and',boats.length,'fishing hulls checked')
}
