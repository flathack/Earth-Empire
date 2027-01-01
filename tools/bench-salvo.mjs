// Fixed 8-seat stress scenario. Time only the tick in which all shells land.
import assert from 'node:assert/strict'
import {cpus} from 'node:os'
import {fixture} from '../tests/helpers/army.js'
import {step} from '../src/sim.js'
import {checksum} from '../src/replay.js'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'

function snapshot(profile,count,mixed=false,reverse=false){
  const {game}=fixture(profile)
  const soldiers=game.entities.filter(e=>e.type==='soldier')
  for(const s of soldiers)Object.assign(s,{order:null,cooldown:0})
  for(let i=0;i<count;i++){
    const index=2*Math.floor(i*1024/count)
    const gun=soldiers[index],target=soldiers[index+1]
    equip(gun,catalogue(profile).byId.get('trench-mortar'))
    if(mixed)gun.x+=Math.sign(-gun.x)*(i%5)*2
    gun.order={type:'attack',target:target.id}
  }
  if(reverse)game.entities.reverse()
  step(game)
  assert.equal(game.projectiles.length,count)
  if(!mixed)assert.ok(game.projectiles.every(p=>p.due===2))
  return JSON.stringify(game)
}

console.log(cpus()[0].model,process.version)
for(const profile of ['EE','AoC'])for(const count of [1,32,256,1024]){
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

// Check every state through five different flight durations and a resignation.
// Keep this untimed. The digest includes the full queue as well as casualties.
for(const profile of ['EE','AoC'])for(const reverse of [false,true]){
  const game=JSON.parse(snapshot(profile,1024,true,reverse))
  const states=[],queue=[]
  for(let tick=1;tick<=10;tick++){
    if(tick===3)game.players[0].resigned=true
    if(tick>1)step(game)
    queue.push(game.projectiles?.length??0)
    states.push(checksum(game))
  }
  assert.deepEqual(queue,[1024,819,461,307,153,0,0,0,0,0])
  console.log(profile,reverse?'reverse':'mixed',checksum(states))
}
