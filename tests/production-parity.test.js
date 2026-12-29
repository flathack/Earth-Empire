import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {command,createGame,step} from '../src/sim.js'

// Captured from 468a97c before the Rust port. Track the state on every tick,
// including intermediate charges and per-worker contributions, not just totals.
// The selected starting buildings and units have identical rates in both profiles.
const traces={
  river:'ba79ea3911429c8662d27a82a7f762cf2836aeac84ebe779dcf043e369ef99af',
  plains:'c33dbd78f626d3314e8cb201aba7d7787b7918512f3e28120daa5fa8506c1e12'
}
for(const profile of ['EE','AoC'])for(const [mapType,expected] of Object.entries(traces))test(profile+' '+mapType+' production parity over 400 ticks',()=>{
  const game=createGame(2,{profile,mapType,seed:mapType==='plains'?42:undefined,stock:'deathmatch'})
  const [town,barracks,a,b,c,d]=game.entities
  const p=game.players[0],hash=createHash('sha256')
  const issue=(units,type,params)=>assert.equal(command(game,0,{type,ids:units.map(u=>u.id),...params}),null)
  function until(tick){
    while(game.tick<tick){
      step(game)
      const own=game.entities.filter(e=>e.owner===0).map(e=>[
        e.id,e.type,e.hp,e.staff,e.buildLeft,e.completedHp,e.queue,e.order?.type,
        e.order?.target,e.order?.pending,e.order?.elapsed,e.order?.first
      ])
      hash.update(JSON.stringify([game.tick,p.wood,p.stone,p.food,own]))
    }
  }
  // Start two crews in range on both boards to isolate rates from route choice.
  Object.assign(a,{x:20,z:15})
  Object.assign(b,{x:21,z:15})
  Object.assign(c,{x:barracks.x+2.6,z:barracks.z})
  Object.assign(d,{x:barracks.x+2.6,z:barracks.z+1})
  barracks.hp-=451
  issue([c,d],'repair',{target:barracks.id})
  issue([a,b],'build',{kind:'house',x:20.125,z:12.875})
  const house=game.entities.at(-1)
  issue([a,b],'build',{kind:'settlement',x:26.375,z:12.875,append:true})
  const site=game.entities.at(-1)
  issue([town],'rally',{x:29.625,z:17.125})
  for(let i=0;i<3;i++)issue([town],'train',{kind:'villager'})
  until(16)
  assert.ok(house.hp>1&&house.buildLeft>0)
  assert.ok(barracks.hp>barracks.maxHp-451&&barracks.hp<barracks.maxHp)
  issue([house],'abandon')
  assert.ok(!game.entities.includes(house))
  assert.equal(a.order.target,site.id)
  issue([town],'cancel',{kind:'villager'})
  until(150)
  assert.equal(site.buildLeft,0)
  assert.equal(barracks.hp,barracks.maxHp)
  assert.equal(town.queue.length,0)
  const workers=game.entities.filter(e=>e.owner===0&&e.type==='villager')
  assert.equal(workers.length,6)
  issue(workers.slice(0,5),'populate',{target:site.id})
  until(400)
  assert.equal(site.staff,5)
  assert.equal(site.type,'town')
  assert.equal(hash.digest('hex'),expected)
})
