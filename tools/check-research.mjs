import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {buildings} from '../web/construction.js'
import {tributeQuote,resources as stocks} from '../web/tribute.js'
import {technologies} from '../web/research.js'
const resources={Holz:'wood',Feldarbeit:'farm',Eisen:'iron',Gold:'gold',Stein:'stone',Tribut:'tribute'}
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
    const hits=attr.filter(row=>resources[row.Attribut]===(tech.resource??'tribute')&&Number(row.Epoche)===tech.epoch)
    assert.equal(hits.length,1,tech.id)
    const [row]=hits
    names.set(tech.id,row.Forschung)
    const cost=costs.find(c=>c.Kennung===row.Forschung)
    assert.ok(cost,tech.id)
    assert.deepEqual([tech.price.food??0,tech.price.wood,0,0,tech.price.iron??0,tech.ticks*500],
      [cost.Nahrung,cost.Holz,cost.Stein,cost.Gold,cost.Eisen,cost.Zeit_roh].map(Number),tech.id)
    if(tech.site==='university'){
      assert.ok(cost.Zuordnungen.includes('University'))
      assert.equal(tech.fee/100,Number(row.WertB))
      continue
    }
    assert.equal(tech.percent/100,-Number(row.WertB),tech.id)
    assert.ok(cost.Zuordnungen.includes(tech.site==='town'?'Town Center':'Granary'),tech.id)
    if(tech.requires)assert.ok(effects.some(effect=>effect.Aktion==='Freischaltung'&&
      effect.Forschung===names.get(tech.requires)&&effect.Zieltechnik===row.Forschung),tech.id)
  }
  const u=read(profile+'-Bauten').find(r=>r.Kennung==='b  University')
  assert.deepEqual(buildings.university,{wood:+u.Holz,stone:+u.Stein,hp:+u.LP,ticks:+u.Zeit_roh/500})
  assert.equal(+u.Block,3)
  console.log(profile,attr.length,'technologies and university verified')
}

// Cross-check every original field independently of its display ordering.
const probes=read('Tribut')
assert.equal(probes.length,120)
for(const profile of ['EE','AoC'])for(const law of [false,true]){
  const player={tech:law?['commercialLaw']:[]}
  const matching=probes.filter(r=>r.Profil===profile&&r.Technik===(law?'Commercial Law':'Basis'))
  for(const amount of [100,200,300,500,1000,10000]){
    const rows=matching.filter(r=>+r.Betrag===amount)
    assert.deepEqual(rows.map(r=>+r.Ressourcenfeld).sort(),[2,3,4,5,6])
    for(const key of stocks){
      const quote=tributeQuote([{to:1,[key]:amount}],player)
      for(const row of rows){
        assert.equal(quote.fee[key],+row.Gebühr)
        assert.equal(quote.total[key],+row.Gesamt)
      }
    }
  }
}
console.log(probes.length,'tribute cost probes verified')
