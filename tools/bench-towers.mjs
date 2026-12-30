// Fixed 8-seat stress scenario. Time the entire tick, including retaliation.
import assert from 'node:assert/strict'
import {cpus} from 'node:os'
import {fixture} from '../tests/helpers/army.js'
import {step} from '../src/sim.js'
import {checksum} from '../src/replay.js'
import {fortSpec} from '../web/forts.js'

function snapshot(profile,count){
  const {game}=fixture(profile)
  for(const s of game.entities)if(s.type==='soldier')Object.assign(s,{order:null,cooldown:0})
  const {ticks,hp}=fortSpec('tower',game.forts)
  for(let i=0;i<count;i++){
    const slot=Math.floor(i*128/count)
    game.entities.push({type:'tower',owner:i%8,id:game.nextId++,hp,maxHp:hp,buildTotal:ticks,buildLeft:0,
      x:slot%16*5-37.5,z:Math.floor(slot/16)*5-17.5})
  }
  return JSON.stringify(game)
}

console.log(cpus()[0].model,process.version)
for(const profile of ['EE','AoC'])for(const count of [1,32,128]){
  const start=snapshot(profile,count),times=[]
  let hash
  for(let i=0;i<25;i++){
    const game=JSON.parse(start)
    const begin=performance.now()
    step(game)
    const elapsed=performance.now()-begin
    if(i>=5)times.push(elapsed)
    assert.ok(game.entities.some(e=>e.type==='tower'&&e.shot))
    hash??=checksum(game)
    assert.equal(checksum(game),hash)
  }
  times.sort((a,b)=>a-b)
  console.log(profile,count,hash,...[.5,.95].map(p=>times[Math.ceil(p*times.length)-1].toFixed(2)))
}
