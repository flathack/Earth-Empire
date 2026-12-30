// Requires the user's local AoC table exports. Do not copy rows into the build.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalogue} from '../web/army.js'
import {kernel} from '../web/kernel.js'

function read(table){
  const file=new URL('../local/recherche/AoC/'+table+'.csv',import.meta.url)
  const [header,...lines]=readFileSync(file,'utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
  const fields=header.split(';')
  return lines.map(line=>{
    const row=line.split(';')
    assert.equal(row.length,fields.length)
    return Object.fromEntries(fields.map((f,i)=>[f,row[i]]))
  })
}
const combat=new Map(read('Kampf').map(row=>[row.Objekt,row]))
const changes=read('Typwechsel').filter(row=>row.Ausloeser==='Flaming Arrows Civ Power')
assert.equal(changes.length,3)
const units=[...catalogue('AoC').byId.values()]
for(const {Alt,Neu} of changes){
  const base=combat.get(Alt),fire=combat.get(Neu)
  const unit=units.find(u=>u.object===+base.ObjektID)
  assert.equal(unit.from,+fire.Epoche_roh)
  assert.equal(unit.to,6)
  for(const key of ['LP','Angriff','Intervall_roh','Reichweite','ProjektilID','Angriffsklasse','Waffencode'])
    assert.equal(base[key],fire[key],key)
  for(let age=1;age<=15;age++)assert.equal(kernel.flaming_object(1,age,unit.object),
    age>=unit.from&&age<=unit.to?+fire.ObjektID:0)
}
const fire=read('Katastrophen').find(row=>row.Name==='Flaming Arrows')
assert.equal(+fire.F104,.05)
console.log('Three bow variants and candidate F104 checked. Probability still requires a live test.')
