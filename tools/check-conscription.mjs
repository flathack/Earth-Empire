// Local audit only. Never infer scenario availability from a shared upgrade.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {warriors} from '../web/warriors.js'

function rows(table,profile='AoC'){
  const url=new URL('../local/recherche/'+profile+'/'+table+'.csv',import.meta.url)
  return readFileSync(url,'utf8').trim().split(/\r?\n/).slice(1).map(row=>row.split(';'))
}
function one(data,column,value){
  const found=data.filter(row=>row[column]===String(value))
  assert.equal(found.length,1,'Expected a unique reference for '+value)
  return found[0]
}
const tech=rows('Techniklinks'),combat=rows('Kampf')
const regular=one(combat,0,warriors.find(hero=>hero.id==='caesar').object)
const special=one(combat,1,'h2-5 Julius Caesar (Morale, Conscript)')
assert.notEqual(special[0],regular[0])
assert.deepEqual(special.slice(2,21),regular.slice(2,21))
const common=one(tech,3,'h Julius Caesar'),scenario=one(tech,3,'h Julius Caesar (Conscript)')
assert.equal(common[7],scenario[7])
assert.equal(scenario[9],'x Single Player Settlement')
assert.equal(common[9],'b  Town Center | b  Capitol')
assert.equal(one(rows('Typwechsel'),1,common[8])[3],regular[1])
const casters=one(tech,3,'Conscription Spell')[9].split(' | ')
assert.ok(casters.includes(special[1])&&!casters.includes(regular[1]))
assert.ok(!rows('Techniklinks','EE').some(row=>row[3]==='Conscription Spell'))
const event=one(rows('Ereignisse'),0,one(tech,3,'Conscription Upgrade')[5])
assert.equal(event[4],'1')
const effect=one(rows('Effekte'),0,event[5])
const group=one(rows('Gruppen'),0,effect[9])
assert.equal(group[1],'Citizens 1')
assert.equal(one(combat,0,effect[8])[1],'Inf05 - Pilum')
assert.equal(one(rows('Katastrophen'),1,'Conscription').at(-3),group[0])
console.log('AoC special settlement, casters:',casters.length,'target group:',group[0],'result:',effect[8])
