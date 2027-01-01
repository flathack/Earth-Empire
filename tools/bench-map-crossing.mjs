import assert from 'node:assert/strict'
import {createGame,step,command} from '../src/sim.js'
import {worldSize} from '../web/terrain-rules.js'

// One order, no bonuses. Measure game time including routing and detours.
for(const mapSize of [5,8,9]){
  const game=createGame(2,{profile:'EE',mapType:'generated',terrainKind:3,mapSize,seed:42})
  const width=worldSize(game.settings),x=width/2-10
  const unit=game.entities.find(e=>e.type==='villager'&&e.owner===0)
  Object.assign(unit,{x:-x,z:0,order:null})
  assert.equal(command(game,0,{type:'move',ids:[unit.id],x,z:0}),null)
  while(unit.order&&game.tick<50000&&game.winner===null)step(game)
  assert.equal(unit.order,null)
  assert.ok(Math.hypot(unit.x-x,unit.z)<.1,'citizen did not reach the east side')
  console.log({width,distance:2*x,ticks:game.tick,seconds:game.tick/10})
}
