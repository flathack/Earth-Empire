import assert from 'node:assert/strict'
import {createGame} from '../../src/sim.js'
import {updateVision} from '../../src/visibility.js'

// Shared by the live network load and the fixed-view camera benchmark.
export function fixture(profile){
  const game=createGame(8,{profile,startEpoch:10,stock:'deathmatch',mapType:'plains',seed:42})
  const base=game.entities.find(e=>e.type==='soldier')
  game.entities=game.entities.filter(e=>e.type!=='soldier')
  const obstacles=game.entities.slice()
  // Separate paired firing lines from starting settlements and resources.
  let pairs=0
  for(let z=-44;z<=44&&pairs<1024;z+=2.5){
    for(let x=-44;x<=44&&pairs<1024;x+=1.25){
      if(obstacles.some(e=>Math.hypot(e.x-x,e.z-z)<(e.owner<0?2.5:5)))continue
      const owner=2*(pairs%4)
      const id=game.nextId
      for(let j=0;j<2;j++)game.entities.push({...base,owner:owner+j,x,z:z+j*1.1,
        id:game.nextId++,cooldown:pairs%20,order:{type:'attack',target:id+1-j}})
      pairs++
    }
  }
  assert.equal(pairs,1024)
  return {version:1,seats:Array(8).fill(null),game,lobby:[0,1,0,1,0,1,0,1],fog:updateVision(game)}
}
