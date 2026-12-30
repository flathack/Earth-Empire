import test from 'node:test'
import assert from 'node:assert/strict'
import {sail} from '../src/fishing.js'

// Coastal ferry trajectory recorded before the navigation port at 33df95e.
test('a ferry consumes coastal waypoints, holds course on a failed search and redirects to a direct landing',()=>{
  const settings={mapType:'generated',terrainVersion:4,terrainKind:1,mapSize:2,mapPlayers:2,seed:42}
  const game={settings,transport:5,players:[{ferryLevel:1}]}
  const boat={type:'boat',owner:0,x:-49.15,z:4.78,transport:true,order:{type:'land'}}
  const distant={x:-37,z:-25},landing={x:-48.5,z:-8}
  let elapsed=0
  function advance(to){
    elapsed++
    return !!sail(boat,to,0,game)
  }
  for(const [tick,x,z,count,nextZ] of [
    [1,-49.12060978883699,4.43123616086556,13,3],
    [6,-49,3,12,1],
    [12,-49,1,11,-1],
    [15,-49,-0.04999999999999993,11,-1],
  ]){
    while(elapsed<tick)assert.equal(advance(distant),false)
    assert.deepEqual([boat.x,boat.z,boat.order.path.length],[x,z,count])
    assert.deepEqual(boat.order.path.at(-1),{x:-49,z:nextZ})
  }
  const saved=structuredClone(boat)
  assert.equal(advance({x:-49,z:-20}),false)
  assert.deepEqual(boat,saved)
  assert.equal(advance(landing),false)
  assert.deepEqual(boat.order,{type:'land',portX:-48.5,portZ:-8,path:[]})
  assert.deepEqual([boat.x,boat.z],[-48.978030828466856,-0.39930982737699666])
  while(elapsed<38)assert.equal(advance(landing),false)
  assert.equal(advance(landing),true)
  assert.deepEqual([boat.x,boat.z],[landing.x,landing.z])
})
