// Fixed 8-seat stress scenario. Time only the tick in which all shells land.
import assert from 'node:assert/strict'
import {cpus} from 'node:os'
import {fixture} from '../tests/helpers/army.js'
import {step} from '../src/sim.js'
import {checksum} from '../src/replay.js'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'

function snapshot(profile,count){
  const {game}=fixture(profile)
  const soldiers=game.entities.filter(e=>e.type==='soldier')
  for(const s of soldiers)Object.assign(s,{order:null,cooldown:0})
  for(let i=0;i<count;i++){
    const index=2*Math.floor(i*1024/count)
    const gun=soldiers[index],target=soldiers[index+1]
    equip(gun,catalogue(profile).byId.get('trench-mortar'))
    gun.order={type:'attack',target:target.id}
  }
  step(game)
  assert.equal(game.projectiles.length,count)
  assert.ok(game.projectiles.every(p=>p.due===2))
  return JSON.stringify(game)
}

console.log(cpus()[0].model,process.version)
for(const profile of ['EE','AoC'])for(const count of [1,32,256]){
  const start=snapshot(profile,count),times=[]
  let hash
  for(let i=0;i<25;i++){
    const game=JSON.parse(start)
    const begin=performance.now()
    step(game)
    const elapsed=performance.now()-begin
    if(i>=5)times.push(elapsed)
    assert.equal(game.projectiles,undefined)
    assert.ok(game.entities.some(e=>e.type==='soldier'&&e.hp<e.maxHp))
    hash??=checksum(game)
    assert.equal(checksum(game),hash)
  }
  times.sort((a,b)=>a-b)
  console.log(profile,count,hash,...[.5,.95].map(p=>times[Math.ceil(p*times.length)-1].toFixed(2)))
}
