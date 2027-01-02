import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {technologies} from '../web/research.js'

test('globe and rectangle share every economic technology',async()=>{
  const source=await readFile(new URL('../crates/earth-sim/src/globe/system/economy.rs',import.meta.url),'utf8')
  const table=source.slice(source.indexOf('pub const TECHS'),source.indexOf('\n];'))
  const rows=[...table.matchAll(/tech\(([^]*?)\n {4}\)/g)].map(([,args])=>args.split('\n').map(s=>s.trim().replace(/,$/,'')).filter(Boolean))
  const names=new Map(rows.map(r=>[r[0],JSON.parse(r[1])]))
  const globe=rows.map(([,key,de,en,epoch,food,wood,percent,ticks,resource,site,requires])=>({
    id:JSON.parse(key),de:JSON.parse(de),en:JSON.parse(en),epoch:+epoch,food:+food,wood:+wood,percent:+percent,ticks:+ticks,
    resource:resource.split('::')[1].toLowerCase(),site:site.endsWith('Granary')?'granary':'town',
    requires:names.get(requires.match(/\d+/)?.[0])}))
  const flat=technologies.filter(t=>['wood','stone','gold','iron','forage','farm'].includes(t.resource)).map(
    ({id,de,en,epoch,price,percent,ticks,resource,site,requires})=>({id,de,en,epoch,food:price.food??0,wood:price.wood??0,percent,ticks,resource,site,requires}))
  const sorted=list=>list.toSorted((a,b)=>a.id<b.id?-1:1)
  assert.equal(globe.length,27)
  assert.deepEqual(sorted(globe),sorted(flat))
})
