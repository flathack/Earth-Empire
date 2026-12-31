import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {supplyPiers} from '../web/shore-sites.js'
import {kernel} from '../web/kernel.js'

// Synthetic continental load. Time only the work before each route or step.
// Distribute one scout beside every second house, outside sight of the rest.
const game=createGame(8,{mapType:'generated',terrainKind:1,mapSize:8,seed:42,startEpoch:13})
const units=[],houses=[]
for(let i=0;i<256;i++){
  const x=(i%16-8)*100,z=(Math.floor(i/16)-8)*100
  houses.push({id:i+1,type:'house',owner:1+i%7,x,z,hp:500,maxHp:500})
  for(let owner=0;owner<8;owner++)units.push({
    type:'villager',owner,id:300+units.length,hp:50,maxHp:50,x:x+6+owner,z:z+(i%2)*30
  })
}
game.entities=[...houses,...units]
const fog=updateVision(game)
const view=playerView(game,0,fog[0])
assert.equal(view.entities.filter(e=>e.type==='house').length,128)
for(const state of [game,view]){
  supplyPiers(state,0)
  for(const [i,{x,z}] of houses.entries())
    assert.equal(!!kernel.motor_leg_clear(x,z,x,z),!!(i%2))
}
for(const revision of [5,6]){
  game.shoreSites=revision
  const samples=[]
  for(let i=0;i<110;i++){
    const start=performance.now()
    for(let n=0;n<10;n++)supplyPiers(game,0)
    if(i>=10)samples.push((performance.now()-start)/10)
  }
  samples.sort((a,b)=>a-b)
  console.log({revision,units:units.length,houses:houses.length,medianMs:samples[49],p95Ms:samples[94]})
}
