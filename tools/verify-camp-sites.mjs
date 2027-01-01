import assert from 'node:assert/strict'
import {createGame,command} from '../src/sim.js'
import {updateVision,playerView} from '../src/visibility.js'
import {siteFor,miningSite} from '../src/bot-sites.js'
import {farmOrder} from '../src/bot-farms.js'

// Probe independent projects on fresh camps. Only the planner's inputs
// simulate a returned miner or exhausted berries. The server sees all
// original resources, including obstacles outside the player's vision.
const results={stable:0,siege:0,settlement:0,barracks:0,archery:0,granary:0,pair:0}
for(let terrainKind=0;terrainKind<7;terrainKind++){
  for(const profile of ['EE','AoC'])for(const kind of Object.keys(results)){
    const game=createGame(8,{mapType:'generated',terrainKind,mapSize:8,seed:42,startEpoch:kind==='archery'?3:9,profile})
    assert.equal(game.housing,8)
    assert.equal(game.settings.terrainVersion,5)
    const fog=updateVision(game)
    for(let player=0;player<8;player++){
      const label=JSON.stringify({terrainKind,profile,kind,player})
      const view=playerView(game,player,fog[player])
      const own=view.entities.filter(e=>e.owner===player)
      const town=own.find(e=>e.type==='town'),workers=own.filter(e=>e.type==='villager')
      const resources=view.entities.filter(e=>e.owner===-1&&!e.remembered)
      const mine=resources.find(e=>e.type==='iron'&&Math.hypot(e.x-town.x,e.z-town.z)<=15)
      assert.ok(mine,label)
      const miner={...workers[0],order:{type:'gather',target:mine.id,returning:false}}
      const depot=planning=>miningSite(view,town,[miner],resources,own,[],planning)
      const build=(kind,site,worker=workers[0])=>({type:'build',ids:[worker.id],kind,...site})
      function probe(){
        if(kind==='settlement')return depot(false)
        if(kind==='granary')return farmOrder(view,town,own,workers,resources.filter(e=>e.type!=='berries'))
        const reserved=kind==='pair'?depot(true):undefined
        if(kind==='pair'&&!reserved)return
        const type=reserved?'barracks':kind
        const site=siteFor(town,view,reserved,undefined,type)
        if(!site)return
        if(!reserved)return build(type,site)
        if(Math.hypot(site.x-reserved.x,site.z-reserved.z)<12.25)return
        return [build(type,site,workers[1]),build('settlement',reserved)]
      }
      // Only rotate the search order, without revealing extra contacts.
      let orders
      for(let attempt=0;attempt<20&&!orders;attempt++){
        view.tick=attempt*60
        orders=probe()
      }
      assert.ok(orders,label)
      if(kind!=='pair')assert.equal(orders.kind,kind,label)
      for(const order of [orders].flat())assert.equal(command(game,player,order),null,label)
      results[kind]++
    }
  }
}
for(const accepted of Object.values(results))assert.equal(accepted,112)
console.log('Continental camp sites, 672 single projects and 112 reserved pairs',results)
