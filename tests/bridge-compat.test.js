import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {assignLane,shareBridge,crossingPoint} from '../src/bridge.js'
import {createGame,command,step} from '../src/sim.js'

// Capture the pre-port order fields and intermediate steering points. Include
// dead units, a centre lane of zero, occupied ramps and already split queues.
test('bridge sharing and steering reproduce c8ead46 over all movement revisions',()=>{
  const hash=createHash('sha256')
  const distances=[-7,-4.651,-4.65,-4,0,.001,5.85,6.85,7.85,11.85]
  for(let version=1;version<=8;version++)for(let n=2;n<=200;n++){
    const units=Array.from({length:n},(_,i)=>{
      const side=i%3===0?-1:1
      const order={x:i%2?25:-25,z:side*(i%4?26:7.25)}
      assignLane(order,i,version,n,-side*26)
      if(i%11===0)delete order.wideLane
      return {order,x:i%5-2,z:side*distances[i%distances.length],hp:i%13?10:0}
    })
    if(version>=2)shareBridge(units,version)
    hash.update(JSON.stringify(units.map(u=>[u.order,crossingPoint(u)])))
  }
  assert.equal(hash.digest('hex'),'cae766e93774e6755d133729e29e0a1ad62b682c808ce9a2a29b681d8918a333')
})

test('queued patrols use the preceding waypoint and reverse after reload',()=>{
  for(const version of [7,8]){
    const game=createGame(1)
    game.movement=version
    game.entities=[-1,1].map(x=>({id:game.nextId++,type:'villager',owner:0,x,z:14,
      hp:65,maxHp:65,cooldown:0,order:null}))
    const ids=game.entities.map(e=>e.id)
    assert.equal(command(game,0,{type:'move',ids,x:0,z:-14}),null)
    assert.equal(command(game,0,{type:'patrol',ids,x:0,z:16,append:true}),null)
    for(const {order} of game.entities){
      assert.ok(order.lane<0)
      const leg=order.waypoints[0]
      assert.ok(leg.lane>0)
      assert.equal(leg.patrol.z,order.z)
    }
    const restored=JSON.parse(JSON.stringify(game))
    const seen=new Set()
    for(let i=0;i<240;i++){
      step(game)
      step(restored)
      const order=game.entities[0].order
      if(order?.patrol&&order.lane)seen.add(Math.sign(order.lane))
    }
    assert.deepEqual([...seen],[1,-1])
    assert.deepEqual(restored,game)
  }
})
