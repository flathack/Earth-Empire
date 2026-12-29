import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {technologies} from '../web/research.js'
const resources={Holz:'wood',Feldarbeit:'farm',Eisen:'iron',Gold:'gold',Stein:'stone'}
function read(filename){
  const url=new URL('../local/recherche/'+filename+'.csv',import.meta.url)
  const [head,...lines]=readFileSync(url,'utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
  const fields=head.split(';')
  return lines.map(line=>{
    const row=line.split(';')
    assert.equal(row.length,fields.length)
    return Object.fromEntries(fields.map((f,i)=>[f,row[i]]))
  })
}
for(const profile of ['EE','AoC']){
  const costs=read(profile+'-Forschung')
  const effects=read(profile+'/Forschungsfolgen')
  const attr=effects.filter(row=>row.Aktion==='Attribut'&&Object.hasOwn(resources,row.Attribut))
  assert.equal(technologies.length,attr.length)
  const names=new Map()
  for(const tech of technologies){
    const hits=attr.filter(row=>resources[row.Attribut]===tech.resource&&Number(row.Epoche)===tech.epoch)
    assert.equal(hits.length,1,tech.id)
    const [row]=hits
    names.set(tech.id,row.Forschung)
    const cost=costs.find(c=>c.Kennung===row.Forschung)
    assert.ok(cost,tech.id)
    assert.deepEqual([tech.price.food,tech.price.wood,0,0,0,tech.ticks*500],
      [cost.Nahrung,cost.Holz,cost.Stein,cost.Gold,cost.Eisen,cost.Zeit_roh].map(Number),tech.id)
    assert.equal(tech.percent/100,-Number(row.WertB),tech.id)
    assert.ok(cost.Zuordnungen.includes(tech.site==='town'?'Town Center':'Granary'),tech.id)
    if(tech.requires)assert.ok(effects.some(effect=>effect.Aktion==='Freischaltung'&&
      effect.Forschung===names.get(tech.requires)&&effect.Zieltechnik===row.Forschung),tech.id)
  }
  console.log(profile,attr.length,'economic technologies verified')
}
