// Fixed 8-seat stress scenario. Time the entire tick, including movement and combat.
import assert from 'node:assert/strict'
import {cpus} from 'node:os'
import {fixture} from '../tests/helpers/army.js'
import {step} from '../src/sim.js'
import {checksum} from '../src/replay.js'


function snapshot(profile,mode){
  const {game}=fixture(profile)
  for(const s of game.entities){
    if(s.type!=='soldier')continue
    s.order=null
    if(mode==='march')s.order={type:'move',x:s.x,z:s.z,engage:true}
    else s.behaviour=mode
  }
  return JSON.stringify(game)
}

console.log(cpus()[0].model,process.version)
for(const profile of ['EE','AoC'])for(const mode of ['march','stand','guard','aggressive']){
  const start=snapshot(profile,mode),times=[]
  let hash
  for(let i=0;i<25;i++){
    const game=JSON.parse(start)
    const begin=performance.now()
    step(game)
    const elapsed=performance.now()-begin
    if(i>=5)times.push(elapsed)
    assert.ok(game.entities.some(e=>e.type==='soldier'&&e.order?.target))
    hash??=checksum(game)
    assert.equal(checksum(game),hash)
  }
  times.sort((a,b)=>a-b)
  console.log(profile,mode,hash,...[.5,.95].map(p=>times[Math.ceil(p*times.length)-1].toFixed(2)))
}
