// Local-only comparison of export links and untyped fields. No raw files in Git.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

function rows(profile,file){
  const path=new URL('../local/recherche/'+profile+'/'+file+'.csv',import.meta.url)
  const [header,...data]=readFileSync(path,'utf8').trim().split(/\r?\n/).map(s=>s.split(';'))
  return data.map(row=>Object.fromEntries(header.map((k,i)=>[k,row[i]])))
}
const common=[
  [1013,292,10],[1016,291,8],[1017,298,9],
  [1018,296,3],[1019,37,7],[1022,297,4]
]
const baseline=rows('EE','Katastrophen')
for(const profile of ['EE','AoC']){
  const table=rows(profile,'Katastrophen')
  assert.deepEqual(table.slice(0,baseline.length),baseline)
  const links=rows(profile,'Techniklinks').filter(r=>r.Typ==='5'&&r.Orte.split(' | ').includes('Prophet'))
  const expected=profile==='EE'?common:[...common,[1089,658,32]]
  assert.equal(links.length,expected.length)
  for(const [key,event,index] of expected){
    const link=links.find(r=>Number(r.Schluessel)===key)
    assert.equal(Number(link?.EventID),event)
    // Candidate pairing by label. The link table alone does not prove that
    // the field values are energy, elapsed milliseconds or simulation ticks.
    const row=table.find(r=>Number(r.Index)===index)
    assert.ok(row?.Name&&row.F140&&row.F220)
    console.log(profile,key,event,index,'F140',row.F140,'F220',row.F220)
  }
  console.log(profile,links.length,'prophet links,',baseline.length,'shared records')
}
