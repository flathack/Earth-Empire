import {footprint,checkSite} from '../web/construction.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {kernel} from '../web/kernel.js'
import {worldSize} from '../web/terrain-rules.js'
import {createGame,step} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {checkpoint,checksum,recordFrom,replay} from '../src/replay.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'

function climate(game){
  worldSize(game.settings)
  return kernel.terrain_climate()
}
for(const profile of ['EE','AoC'])test(profile+' climate revision survives alternating rooms, saves and replay',()=>{
  for(const [seed,previous,current] of [[0,0,0],[2,0,1],[5,2,0],[7,0,2],[4294967295,2,1]]){
    const settings={profile,mapType:'generated',terrainKind:1,mapSize:0,seed}
    const old=createGame(2,{...settings,terrainVersion:3})
    const modern=createGame(2,settings)
    assert.equal(modern.settings.terrainVersion,4)
    assert.deepEqual(modern.entities,old.entities)
    for(const game of [old,modern,old,modern]){
      const zone=game===old?previous:current
      assert.equal(climate(game),zone)
      const fog=updateVision(game),data={game,fog,seats:['a','b'],version:1,replay:recordFrom(game,fog)}
      step(game)
      data.fog=updateVision(game,fog)
      checkpoint(data)
      const {payload,format}=encodeMatch(data)
      const saved=JSON.parse(JSON.stringify({...payload,format}))
      checkSave(saved)
      const replayed=replay(saved.replay,game.tick)
      assert.equal(climate(replayed),zone)
      assert.equal(checksum(replayed),checksum(game))
      saved.game.settings.terrainVersion=game===old?4:3
      assert.throws(()=>checkSave(saved),IncompatibleSave)
    }
  }
  for(const terrainVersion of [0,2,5,3.5,'3',4294967299])
    assert.throws(()=>createGame(2,{mapType:'generated',profile,terrainKind:1,mapSize:0,seed:0,terrainVersion}),RangeError)
})

test('winter and desert retain the same timber, construction clearance and initial vision as v3',()=>{
  for(const profile of ['EE','AoC'])for(const seed of [2,7]){
    const results=[3,4].map(terrainVersion=>{
      const game=createGame(2,{profile,mapType:'generated',terrainKind:1,mapSize:0,seed,terrainVersion})
      const trees=game.entities.filter(e=>e.type==='tree')
      assert.ok(trees.length>0)
      const sites=trees.flatMap(e=>[-.01,.01].map(delta=>{
        const x=e.x+footprint(e)+footprint({type:'house',owner:0})+.25+delta
        return checkSite([e],0,'house',{x,z:e.z},game.settings).error
      }))
      assert.ok(sites.includes('occupied')&&sites.includes(undefined))
      return {sites,trees,vision:updateVision(game)}
    })
    assert.deepEqual(results[0],results[1])
  }
})
