// Verify the field values separately from the scenario interpretation.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalogue} from '../web/army.js'
import {kernel} from '../web/kernel.js'
import {attributes} from '../web/attributes.js'

for(const profile of ['EE','AoC']){
  const rows=name=>{
    const url=new URL('../local/recherche/'+profile+'/'+name+'.csv',import.meta.url)
    const [header,...lines]=readFileSync(url,'utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
    const keys=header.split(';')
    return lines.map(line=>{
      const fields=line.split(';')
      assert.equal(fields.length,keys.length)
      return Object.fromEntries(keys.map((key,i)=>[key,fields[i]]))
    })
  }
  const troops=new Map(rows('Kampf').map(r=>[+r.ObjektID,+r.UpgradeID]))
  const upgrades=new Map(rows('Verbesserungen').map(r=>[+r.Index,r]))
  const {byId}=catalogue(profile)
  const used=new Set()
  for(const {object,id} of byId.values()){
    const key=troops.get(object)
    assert.equal(kernel.attribute_profile(object),key,id)
    used.add(key)
    const row=upgrades.get(key)
    for(const i of attributes.keys()){
      assert.equal(kernel.attribute_percent(object,i),Math.round(+row['F'+(100+4*i)]*100),id)
      assert.equal(kernel.attribute_factor(object,i),Math.round(+row['F'+(156+4*i)]*100),id)
    }
  }
  console.log(profile,byId.size,'trainable types,',used.size,'profiles,',byId.size*attributes.length*2,'field values verified')
}
