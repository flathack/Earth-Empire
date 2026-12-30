import test from 'node:test'
import assert from 'node:assert/strict'
import {miningSite,siteFor} from '../src/bot-sites.js'
import {kernel} from '../web/kernel.js'
import {worldSize} from '../web/terrain-rules.js'

test('diagonal mine at exactly eight metres keeps its unrounded construction order',()=>{
  const town={type:'town',owner:0,id:1,hp:100,x:-9.863,z:15.707}
  const iron={type:'iron',owner:-1,id:2,hp:100,x:-15.51985424949238,z:21.36385424949238}
  const worker={type:'villager',owner:0,id:3,hp:20,x:town.x,z:town.z,order:{type:'gather',target:2,returning:false}}
  const view={settings:{mapType:'river'},entities:[town,iron,worker],vision:'2'.repeat(10000)}
  const order=()=>miningSite(view,town,[worker],[iron],[town,worker],[])
  assert.equal(Math.hypot(iron.x-town.x,iron.z-town.z),8)
  const site=order()
  assert.deepEqual(site,{type:'build',ids:[3],kind:'settlement',x:-18.525058069535206,z:24.369058069535207})
  view.entities.push({...site,hp:50,id:4,type:'house',owner:0})
  const alternate=order()
  assert.ok(alternate)
  assert.notDeepEqual(alternate,site)
  view.vision='1'.repeat(10000)
  assert.equal(order(),undefined)
})

test('barracks respect a reserved depot but can use the last visible fallback',()=>{
  const town={type:'town',owner:0,id:1,hp:100,x:0.125,z:16.125}
  const view={settings:{mapType:'generated',terrainKind:3,mapPlayers:2,mapSize:0,seed:42},
    entities:[town],vision:'2'.repeat(10000)}
  const site=siteFor(town,view)
  assert.deepEqual(site,{x:0.125,z:8.125})
  const other=siteFor(town,view,site)
  assert.ok(Math.hypot(other.x-site.x,other.z-site.z)>=5.25)
  const i=kernel.vision_index(site.x,site.z,worldSize(view.settings))
  view.vision='1'.repeat(i)+'2'+'1'.repeat(9999-i)
  assert.deepEqual(siteFor(town,view,site),site)
})
