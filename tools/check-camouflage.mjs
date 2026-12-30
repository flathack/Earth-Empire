// Requires the user's local AoC table exports. Do not copy rows into the build.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalogue} from '../web/army.js'
import {camouflageUnit} from '../web/camouflage.js'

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
const groups=new Map(read('Gruppen').map(row=>[row.ID,row]))
const family=new Map(read('Kampf').map(row=>[+row.ObjektID,+row.FamilieID]))
const powers=read('Spezialkraefte').filter(row=>row.Name==='Camouflage')
assert.equal(powers.length,1)
const seen=new Set(),families=new Set(),objects=new Set()
for(let id=powers[0].F112;id!=='-1';){
  assert.ok(!seen.has(id),'cyclic reference')
  seen.add(id)
  const group=groups.get(id)
  for(const [keys,values] of [[families,group.Familienfelder],[objects,group.Objektfelder]])
    for(const n of values.split('|').map(Number))if(n>0)keys.add(n)
  id=group.F172
}
let matches=0
const roster=catalogue('AoC').byId
for(const [unit,{object}] of roster){
  assert.ok(family.has(object),unit)
  const eligible=objects.has(object)||families.has(family.get(object))
  assert.equal(camouflageUnit({type:'soldier',unit}),eligible,unit)
  if(eligible)matches++
}
console.log(seen.size,'groups,',matches,'eligible units of',roster.size)
