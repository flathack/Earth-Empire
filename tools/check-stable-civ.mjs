// Private CSV audit. Pass the Gold directory to verify group links and
// surcharges directly in both archives with the local Python reader.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {rows} from './production-data.mjs'
import {cavalry} from '../web/stable.js'
import {bonuses,choiceVersion,points,toggleBonus,troopStat,troopTraining} from '../web/civilizations.js'

const reader=String.raw`
import json, struct, sys
from pathlib import Path
from auswertung import database

def links(folder, width):
    with (Path(sys.argv[1])/folder/'Data/data.ssa').open('rb') as f:
        raw = database(f, b'civilization')
    if len(raw) != 4 + width * struct.unpack_from('<I', raw)[0]:
        raise ValueError('Unexpected civilization layout')
    return {i:struct.unpack_from('<ii', raw, 4 + i * width + 112) for i in [6, 24]}

print(json.dumps({'EE':links('Empire Earth',416),
                  'AoC':links('Empire Earth - The Art of Conquest',600)}))
`
const links=process.argv[2]&&JSON.parse(execFileSync(process.env.PYTHON||'python3',
  ['-B','-c',reader,resolve(process.argv[2])],
  {cwd:new URL('../local/recherche/',import.meta.url),encoding:'utf8'}))

// Editor order. The three armor classes share one bonus and range has none.
const slots=[15,23,6,1,2,4]
const statSlots=[1,2,6,5,4,4,4]
const numbers=text=>text.split('|').map(Number).filter(n=>n>0)
for(const profile of ['EE','AoC']){
  const load=name=>rows(profile+'/'+name)
  const fields=load('Bonusfelder'),selections=load('Zivilisationen'),groups=load('Gruppen')
  const families=new Map(load('Kampf').map(r=>[+r.ObjektID,+r.FamilieID]))
  for(const [table,group,start,name] of [[6,36,88,'Cavalry - Sword'],[24,35,94,'Cavalry - Spear (Melee)']]){
    if(links)assert.deepEqual(links[profile][table],[3,group])
    const members=groups.find(g=>+g.ID===group)
    const explicit=numbers(members.Objektfelder),family=numbers(members.Familienfelder)
    assert.deepEqual(explicit,group===36?[]:profile==='EE'?[139,137,675]:[139,137,675,744,745])
    assert.deepEqual(family,group===36?[15,48]:[])
    const active=object=>explicit.includes(object)||family.includes(families.get(object))
    assert.equal(cavalry.filter(u=>active(u.object)).length,group===36?5:2)
    const source=fields.filter(r=>+r.Tabellenindex===table)
    const picks=selections.filter(r=>r.Gruppe===name)
    assert.equal(source.length,slots.length)
    assert.equal(picks.length,group===36?12:profile==='EE'?10:11)
    const prices=slots.map((slot,i)=>{
      const row=source.find(r=>+r.Slot===slot)
      assert.equal(row.Gruppe,name)
      for(const preset of picks.filter(r=>+r.Slot===slot)){
        assert.deepEqual([preset.WertA,preset.WertB],[row.WertA,row.WertB])
      }
      const id=start+i,mask=toggleBonus(0,id)
      assert.equal(choiceVersion(mask),20)
      assert.equal(bonuses[id].discount,slot===15||slot===23)
      assert.equal(bonuses[id].percent,+row.WertA*100)
      const player={civilization:{version:20,mask}}
      for(const object of families.keys()){
        const delta=active(object)?+row.WertA*100:0
        const quote=troopTraining(player,{object,ticks:100,price:{gold:100,food:100}})
        const cost=slot===23?100-delta:100
        assert.deepEqual(quote,{ticks:slot===15?100-delta:100,price:{food:cost,gold:cost}})
        for(const [stat,field] of statSlots.entries())
          assert.equal(troopStat(mask,object,stat,100),field===slot?100+delta:100)
      }
      return Math.round(+row.WertB*100)
    })
    for(let bits=1;bits<1<<slots.length;bits++){
      let mask=0,total=0,count=0
      for(const [i,price] of prices.entries())if(bits&(1<<i)){
        mask=toggleBonus(mask,start+i)
        total+=price+3*count++
      }
      assert.equal(points(mask),total)
    }
    console.log(profile,name,picks.length,'preset fields, 63 combinations,',families.size,'combat records',
      links?'with archive check':'CSV only')
  }
}
