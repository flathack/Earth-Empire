import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {footprint,checkSite} from '../web/construction.js'
import {kernel} from '../web/kernel.js'
import {worldSize} from '../web/terrain-rules.js'

// Compare like-for-like minimum spacing. Include the clearance between buildings.
for(const profile of ['EE','AoC']){
  for(let mapSize=0;mapSize<kernel.terrain_size_count();mapSize++){
    const game=createGame(2,{profile,mapType:'generated',terrainKind:3,mapSize,seed:42})
    const towns=game.entities.filter(e=>e.type==='town')
    assert.equal(towns.length,2)
    const [a,b]=towns
    const centre={...a,type:'capital',x:0,z:0}
    const radius=footprint(centre)
    assert.equal(radius,footprint(a))
    assert.equal(radius,footprint(b))
    const spacing=kernel.site_distance(radius,radius,false)
    const place=x=>checkSite([centre],0,'settlement',{x,z:0},game.settings,
      Infinity,game.aviation,game.wonder,game.housing).error
    assert.equal(place(spacing-.01),'occupied')
    assert.equal(place(spacing),undefined)
    const width=worldSize(game.settings)
    console.log(JSON.stringify({profile,width,spacing,
      sideInSpacings:+(width/spacing).toFixed(2),
      startInSpacings:+(Math.hypot(a.x-b.x,a.z-b.z)/spacing).toFixed(2)}))
  }
}
