import {cavalry} from '../web/stable.js'
import {buildings,buildTicks,buildPrice} from '../web/construction.js'
import {wonders} from '../web/wonders.js'
import {buildingHealth} from '../web/building-stats.js'
// Optional private CSV exports. Report aggregate checks only.
import {archery} from '../web/archery.js'
import {ferryStats} from '../web/cargo.js'
import {frigates,frigateStatsFor} from '../web/navy.js'
import {siege} from '../web/siege.js'
import {roster} from '../web/infantry.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {bonuses,points,toggleBonus,faithStat,faithTraining} from '../web/civilizations.js'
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
    ['18','Cavalry - Ranged','mounted',6]
  ]){
    const members=objects(groups.get(id))
    const candidates=[...archery,...cavalry]
    const targets=candidates.filter(unit=>members.includes(unit.object))
    assert.equal(targets.length,size)
    assert.equal(allFields.filter(r=>r.Gruppe===group).length,fieldsBySlot.length)
    for(const [slot,suffix,stat,label,foot,mounted] of fieldsBySlot){
      const bonus=bonuses.find(b=>b.key===prefix+suffix)
      const rowsForSlot=allFields.filter(r=>r.Gruppe===group&&r.Slot===slot)
      assert.equal(rowsForSlot.length,1)
      const [row]=rowsForSlot
      const mask=1<<bonus.id
      assert.equal(Number(row.WertA)*100,bonus.percent)
      assert.equal(Number(row.WertB),points(mask)/100)
      const presets=selections.filter(r=>r.Gruppe===group&&r.Slot===slot)
      const count=id==='17'?foot:mounted
      assert.equal(presets.length,count)
      for(const preset of presets){
        assert.equal(preset.Merkmal,label)
        assert.equal(preset.WertA,row.WertA)
        assert.equal(preset.WertB,row.WertB)
      }
      for(const unit of candidates){
        const delta=targets.includes(unit)?bonus.percent:0
        if(stat!==null)assert.equal(kernel.civ_archer_stat(mask,unit.object,stat,100),100+delta)
        else assert.equal(kernel.civ_archer_training(mask,unit.object,slot==='15',100),100-delta)
      }
    }
    console.log(profile,targets.length,group,'checked against',candidates.length,'archery and stable units')
  }
  const recruits=[...archery,...roster(profile),...siege]
  const families=new Map(rows('Kampf').map(row=>[Number(row.ObjektID),Number(row.FamilieID)]))
  for(const [id,group,prefix,count] of [
    ['23','Infantry - Ranged','infantry',18+expansion],
    ['34','Infantry - Sword','sword',6],
    ['19','Infantry - Spear (Melee)','spear',4],
    ['33','Siege Weapons','siege',16],
    ['66','Field Cannon & AT Guns','field',10]
  ]){
    const entry=groups.get(id)
    const ranged=id!=='34'&&id!=='19'
    const members=new Set()
    let current=id
    for(const expected of ({19:expansion?['19','169']:['19'],23:['23','21','22','119'],33:['33','124','126'],66:['66','46']}[id]??[id])){
      assert.equal(current,expected)
      const row=groups.get(current)
      for(const object of objects(row))members.add(object)
      current=row.F172
    }
    assert.equal(current,'-1')
    const familyIDs=entry.Familienfelder.split('|').map(Number).filter(n=>n>0)
    const applies=object=>members.has(object)||familyIDs.includes(families.get(object))
    assert.equal(recruits.filter(u=>applies(u.object)).length,count)
    const fields=allFields.filter(r=>r.Gruppe===group)
    assert.equal(fields.length,id==='33'?9:ranged?7:6)
    for(const [slot,suffix,stat,label] of fieldsBySlot){
      if(stat===3&&!ranged)continue
      const row=fields.find(r=>r.Slot===slot)
      const bonus=bonuses.find(b=>b.key===prefix+suffix)
      const words=[0,0]
      words[bonus.id>>>5]=2**(bonus.id%32)
      assert.equal(points(words)/100,Number(row.WertB))
      assert.equal(bonus.percent,Number(row.WertA)*100)
      for(const preset of selections.filter(r=>r.Gruppe===group&&r.Slot===slot)){
        assert.equal(preset.Merkmal,label)
        assert.equal(preset.WertA,row.WertA)
        assert.equal(preset.WertB,row.WertB)
      }
      for(const {object} of recruits){
        const delta=applies(object)?bonus.percent:0
        if(stat===null)assert.equal(kernel.civ_troop_training(...words,object,slot==='15',100),100-delta)
        else assert.equal(kernel.civ_troop_stat(...words,object,stat,100),100+delta)
      }
    }
    console.log(profile,count,group,'checked against',recruits.length,'recruits')
  }
  for(const [id,object,type,group] of [
    ['41',1,'priest','Religion - Priests'],['38',216,'prophet','Religion - Prophets']
  ]){
    const members=objects(groups.get(id))
    assert.ok([...members].includes(object))
    const fields=allFields.filter(r=>r.Gruppe===group)
    assert.equal(fields.length,5)
    for(const [slot,suffix,stat,label] of fieldsBySlot){
      if(stat===0||stat===6)continue
      const row=fields.find(r=>r.Slot===slot)
      const bonus=bonuses.find(b=>b.key===type+suffix)
      const mask=toggleBonus(0,bonus.id)
      assert.equal(points(mask)/100,Number(row.WertB))
      assert.equal(bonus.percent,Number(row.WertA)*100)
      for(const preset of selections.filter(r=>r.Gruppe===group&&r.Slot===slot))assert.equal(preset.Merkmal,label)
      const player={civilization:{version:11,mask}}
      for(const role of ['priest','prophet']){
        const delta=role===type?bonus.percent:0
        if(stat===null){
          const offer=faithTraining(player,role,{price:{gold:100},ticks:100})
          assert.equal(slot==='15'?offer.ticks:offer.price.gold,100-delta)
        }else assert.equal(faithStat(player,role,stat,100),100+delta)
      }
    }
    console.log(profile,type,'five temple bonuses verified')
  }
  for(const [slot,key,count] of [['16','resistance',4],['20','mountain',4+expansion],['21','population',6+2*expansion]]){
    const general=r=>r.Gruppe==='Civ - General'&&r.Slot===slot
    const entries=selections.filter(general)
    assert.equal(entries.length,count)
    const bonus=bonuses.find(b=>b.key===key)
    const fields=allFields.filter(general)
    assert.equal(fields.length,1)
    for(const row of [...fields,...entries]){
      assert.equal(Number(row.WertA)*100,bonus.percent)
      assert.equal(Number(row.WertB)*100,points(toggleBonus(0,bonus.id)))
    }
    console.log(profile,count,key,'bonuses checked')
  }
  const navalGroup='Ships - Frigates, Cruisers'
  const first=groups.get('24'),second=groups.get('25')
  assert.equal(first.F172,'25')
  assert.equal(second.F172,'-1')
  const ships=new Set([...objects(first),...objects(second)])
  assert.equal(frigates.length,11)
  assert.ok(frigates.every(ship=>ships.has(ship.object)))
  const navalFields=allFields.filter(r=>r.Gruppe===navalGroup)
  assert.equal(navalFields.length,6)
  for(const [slot,suffix,,label] of fieldsBySlot){
    if(slot==='4')continue
    const row=navalFields.find(r=>r.Slot===slot)
    const bonus=bonuses.find(b=>b.key==='frigate'+suffix)
    const mask=toggleBonus(0,bonus.id)
    assert.equal(Number(row.WertA)*100,bonus.percent)
    assert.equal(Number(row.WertB),points(mask)/100)
    for(const preset of selections.filter(r=>r.Gruppe===navalGroup&&r.Slot===slot))assert.equal(preset.Merkmal,label)
    for(const [level,ship] of frigates.entries()){
      const changed=frigateStatsFor({civilization:{version:14,mask}},level)
      const key={Time:'ticks',Cost:'price',Speed:'speed',Health:'hp',Attack:'attack',Range:'range'}[suffix]
      const adjust=n=>Math.round(n*(100+(bonus.discount?-1:1)*bonus.percent)/100)
      const value=key==='range'?ship.range*(100+bonus.percent)/100:key==='price'?
        {wood:adjust(ship.price.wood),iron:adjust(ship.price.iron)}:adjust(ship[key])
      assert.deepEqual(changed,{...ship,[key]:value})
    }
  }
  console.log(profile,frigates.length,'frigate hulls checked')
  const buildingFamilies=groups.get('15').Familienfelder.split('|').map(Number).filter(n=>n>0)
  assert.ok(buildingFamilies.includes(families.get(47)))
  assert.ok(!buildingFamilies.includes(families.get(103)))
  const buildingFields=allFields.filter(r=>r.Gruppe==='Civ - Bldgs, Walls, Towers')
  assert.deepEqual(buildingFamilies,expansion?[3,37,44,46,59]:[3,37,44,46])
  for(const [slot,key] of [['15','buildingTime'],['23','buildingCost']]){
    const field=buildingFields.find(r=>r.Slot===slot)
    const bonus=bonuses.find(b=>b.key===key)
    const mask=toggleBonus(0,bonus.id),player={civilization:{version:18,mask}}
    assert.equal(Number(field.WertA)*100,bonus.percent)
    assert.equal(Number(field.WertB),points(mask)/100)
    assert.equal(bonus.discount,true)
    const reduced=n=>Math.round(n*(1-Number(field.WertA)))
    for(const kind of Object.keys(buildings)){
      if(slot==='15')assert.equal(buildTicks(kind,player),reduced(buildTicks(kind)))
      else for(const [resource,n] of Object.entries(buildPrice(kind)))
        assert.equal(buildPrice(kind,player)[resource],reduced(n))
    }
    console.log(profile,Object.keys(buildings).length,key,'discounts checked')
  }
  const hpField=buildingFields.find(r=>r.Slot==='2')
  const hpBonus=bonuses.find(b=>b.key==='buildingHealth')
  const hpMask=toggleBonus(0,hpBonus.id)
  assert.equal(Number(hpField.WertA)*100,hpBonus.percent)
  assert.equal(Number(hpField.WertB),points(hpMask)/100)
  const sites={barracks:34,town:35,dock:36,navalYard:65,airfield:66,house:37,temple:39,capital:41,farm:42,settlement:43,
    tower:47,granary:52,archery:54,university:60,hospital:62,siege:63,stable:64,wall:467,gate:473,
    ...Object.fromEntries(Object.entries(wonders).map(([key,[id]])=>[key,id]))}
  for(const [kind,id] of Object.entries(sites)){
    assert.ok(buildingFamilies.includes(families.get(id)),kind)
    const boosted=buildingHealth(kind,{civilization:{version:17,mask:hpMask}})
    assert.equal(boosted,Math.round(buildingHealth(kind)*(1+Number(hpField.WertA))),kind)
  }
  console.log(profile,Object.keys(sites).length,'building families and health checked')
  for(const [slot,suffix,,label] of fieldsBySlot){
    if(!['1','5'].includes(slot))continue
    const row=buildingFields.find(r=>r.Slot===slot)
    const bonus=bonuses.find(b=>b.key==='tower'+suffix)
    const mask=toggleBonus(0,bonus.id)
    assert.equal(Number(row.WertA)*100,bonus.percent)
    assert.equal(Number(row.WertB),points(mask)/100)
    for(const preset of selections.filter(r=>r.Gruppe===row.Gruppe&&r.Slot===slot))assert.equal(preset.Merkmal,label)
    for(let rank=0;rank<=6+expansion;rank++){
      if(slot==='1')assert.equal(kernel.civ_tower_attack(mask[2],4,rank),Math.round(kernel.tower_rank_damage(4,rank,0,true)*(1+Number(row.WertA))))
      else assert.equal(kernel.civ_tower_range(mask[2],4,rank),(kernel.tower_range(4)+kernel.tower_bonus(4,rank))*120/100)
    }
  }
  console.log(profile,'watchtower family, attack and range checked')
  const ferryGroup='Ships - Galleys, Transports, Subs'
  const transports=new Set()
  let groupID='27'
  for(const id of ['27','28','65']){
    assert.equal(groupID,id)
    const group=groups.get(id)
    for(const object of objects(group))transports.add(object)
    groupID=group.F172
  }
  assert.equal(groupID,'-1')
  assert.equal(kernel.ferry_count(),6)
  const ferryFields=allFields.filter(r=>r.Gruppe===ferryGroup)
  assert.equal(ferryFields.length,6)
  for(const [slot,suffix,,label] of fieldsBySlot){
    const key={Time:'ticks',Cost:'wood',Speed:'speed',Health:'hp'}[suffix]
    if(!key)continue
    const row=ferryFields.find(r=>r.Slot===slot)
    const bonus=bonuses.find(b=>b.key==='ferry'+suffix)
    const mask=toggleBonus(0,bonus.id)
    assert.equal(Number(row.WertA)*100,bonus.percent)
    assert.equal(Number(row.WertB),points(mask)/100)
    for(const preset of selections.filter(r=>r.Gruppe===ferryGroup&&r.Slot===slot))assert.equal(preset.Merkmal,label)
    for(let ferryLevel=0;ferryLevel<kernel.ferry_count();ferryLevel++){
      assert.ok(transports.has(kernel.ferry_object(ferryLevel)))
      const player={ferryLevel},game={players:[player],transport:5}
      const base=ferryStats(game,0)
      player.civilization={version:15,mask}
      const adjusted=Math.round(base[key]*(100+(bonus.discount?-1:1)*bonus.percent)/100)
      assert.deepEqual(ferryStats(game,0),{...base,[key]:adjusted})
    }
  }
  console.log(profile,kernel.ferry_count(),'transport hulls checked')
  const fishing=bonuses.find(b=>b.key==='fishing')
  const fishSlot=r=>r.Gruppe==='Civ - Economy'&&r.Slot==='17'
  const fishFields=allFields.filter(fishSlot)
  assert.equal(fishFields.length,1)
  const fishPicks=selections.filter(fishSlot)
  assert.equal(fishPicks.length,4)
  for(const row of [...fishFields,...fishPicks]){
    assert.equal(Number(row.WertA)*100,fishing.percent)
    assert.equal(Number(row.WertB)*100,points(toggleBonus(0,fishing.id)))
  }
  assert.ok(fishPicks.every(row=>row.Code==='1553'))
  console.log(profile,fishPicks.length,'fishing bonuses checked')
  const rangeBonus=bonuses.find(b=>b.key==='citizenRange')
  const citizenField=allFields.find(r=>r.Gruppe==='Civ - Citizens'&&r.Slot==='5')
  const rangeMask=toggleBonus(0,rangeBonus.id)
  assert.equal(Number(citizenField.WertA)*100,rangeBonus.percent)
  assert.equal(Number(citizenField.WertB),points(rangeMask)/100)
  const rangePicks=selections.filter(r=>r.Gruppe===citizenField.Gruppe&&r.Slot==='5')
  assert.equal(rangePicks.length,3)
  assert.ok(rangePicks.every(r=>r.Merkmal==='Reichweite'&&r.WertA===citizenField.WertA&&r.WertB===citizenField.WertB))
  for(const id of [32,480]){
    const citizen=rows('Kampf').find(row=>Number(row.ObjektID)===id)
    assert.equal(Number(citizen.Intervall_roh),kernel.citizen_interval())
    assert.equal(Number(citizen.Reichweite),kernel.civ_citizen_range(0))
    assert.equal(Number(citizen.Reichweite)*(1+Number(citizenField.WertA)),kernel.civ_citizen_range(rangeMask[2]))
  }
  console.log(profile,rangePicks.length,'range presets and two citizen weapons checked')
  const citizens=groups.get('39')
  assert.ok([32,480].every(id=>objects(citizens).includes(id)))
  const boats=objects(groups.get(citizens.F172))
  const ids=Array.from({length:5},(_,i)=>kernel.fishing_boat(13,profile==='AoC',i))
  assert.deepEqual(boats,ids)
  console.log(profile,picks.length,'speed presets, 2 citizens and',boats.length,'fishing hulls checked')
}
