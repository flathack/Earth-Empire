// One mine, one worker, identical starting positions. Only the depot moves.
// Keep its centre outside the economic bonus radius (distance² > 20).
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'

function measure(profile,distance){
  const game=createGame(2,{profile,startEpoch:3,mapType:'river'})
  const find=(type,owner)=>game.entities.find(e=>e.type===type&&e.owner===owner)
  const town=find('town',0),worker=find('villager',0),mine=find('gold',-1)
  game.entities=[town,worker,mine,find('town',1)]
  Object.assign(town,{x:-distance,z:20})
  Object.assign(worker,{x:-2,z:20})
  Object.assign(mine,{x:0,z:20})
  const player=game.players[0],stock=player.gold,available=mine.hp
  assert.equal(command(game,0,{type:'gather',target:mine.id,ids:[worker.id]}),null)
  const samples=[]
  let inbound=0,outbound=0,work=0,deliveries=0,firstDelivery
  for(let t=1;t<=3000;t++){
    const {x,z,load=0}=worker,before=player.gold,effort=worker.order?.effort
    step(game)
    const cargo=worker.load??0,credited=player.gold-stock
    if(player.gold!==before){
      assert.equal(player.gold-before,load)
      assert.equal(cargo,0)
      deliveries++
      firstDelivery??=t
    }else if(x!==worker.x||z!==worker.z){
      if(load)inbound++
      else outbound++
    }else {
      assert.equal(worker.order?.type,'gather')
      assert.ok(cargo>load||worker.order.effort!==effort,'idle worker')
      work++
    }
    assert.equal(available-mine.hp,credited+cargo)
    if(t===600||t===3000){
      assert.ok(deliveries>0)
      assert.equal(inbound+outbound+work+deliveries,t)
      samples.push({distance,seconds:t/10,firstDelivery,inbound,outbound,work,deliveries,
        mined:available-mine.hp,credited,stock:player.gold,cargo})
    }
  }
  return samples
}

const run=profile=>[6,10,14].flatMap(distance=>measure(profile,distance))
const EE=run('EE'),AoC=run('AoC')
assert.deepEqual(EE,AoC)
for(const seconds of [60,300]){
  const [near,mid,far]=EE.filter(row=>row.seconds===seconds)
  assert.ok(near.firstDelivery<mid.firstDelivery&&mid.firstDelivery<far.firstDelivery)
  assert.ok(near.credited>mid.credited&&mid.credited>far.credited)
}
console.log(JSON.stringify({ticksPerSecond:10,EE,AoC},null,2))
