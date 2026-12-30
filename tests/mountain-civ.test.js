import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {equip} from '../src/army.js'
import {checkSave} from '../src/saves.js'
import {checksum,recordOrder,replay} from '../src/replay.js'
import {siegeById} from '../web/siege.js'
import {terrainHeight} from '../web/terrain-rules.js'

const hills={mapType:'generated',terrainKind:3,mapSize:0,seed:42}

function hit(profile,from,to,bonus,terrain=hills){
  const game=createGame(2,{profile,startEpoch:4,civilizations:'custom',...terrain})
  // Arrange both soldiers before starting, so the recorded initial state includes the slope.
  const source=game.entities.find(e=>e.type==='soldier'&&e.owner===0)
  const target=game.entities.find(e=>e.type==='soldier'&&e.owner===1)
  equip(source,siegeById.get('catapult'))
  Object.assign(source,{x:from,z:-11})
  Object.assign(target,{x:to,z:-11})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  const mountain={profile,preset:0,version:13,mask:[0,0,128]}
  const normal={profile,preset:0,version:1,mask:1}
  submit(0,{type:'civilization',choice:bonus?mountain:normal})
  submit(1,{type:'civilization',choice:bonus?normal:mountain})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  const live=room.data.game
  const send=cmd=>{
    assert.equal(command(live,0,cmd),null)
    recordOrder(room.data,0,room.data.replay.orders.length+1,cmd)
  }
  send({type:'attack',ids:[source.id],target:target.id})
  step(live)
  const shot=live.projectiles[0]
  assert.deepEqual([shot.sx,shot.sz,shot.x,shot.z],[from,-11,to,-11])
  send({type:'move',ids:[source.id],x:to,z:-11})
  const saved=JSON.parse(JSON.stringify(room.data))
  checkSave(saved)
  const height=(x,z)=>terrain===hills?terrainHeight(live.settings,x,z):0
  const drop=height(shot.sx,shot.sz)-height(shot.x,shot.z)
  const gun=live.entities.find(e=>e.id===source.id)
  let remainingDrop
  while(live.tick<shot.due){
    remainingDrop=height(gun.x,gun.z)-height(shot.x,shot.z)
    step(live)
    step(saved.game)
  }
  assert.equal(checksum(saved.game),checksum(live))
  assert.equal(checksum(replay(room.data.replay,live.tick)),checksum(live))
  return {drop,remainingDrop,loss:target.hp-live.entities.find(e=>e.id===target.id).hp}
}

for(const profile of ['EE','AoC']){
  test(profile+' downhill impact uses the launch point and the firing civilization',()=>{
    const control=hit(profile,20.25,26.25,false)
    const boosted=hit(profile,20.25,26.25,true)
    assert.ok(boosted.drop>1)
    assert.ok(boosted.remainingDrop<1)
    assert.equal(control.loss,85)
    assert.equal(boosted.loss,102)
  })
  test(profile+' uphill, shallow and flat shots receive no mountain bonus',()=>{
    const uphill=hit(profile,24,18,true)
    const shallow=hit(profile,15,21,true)
    assert.ok(uphill.drop<0)
    assert.ok(shallow.drop>0&&shallow.drop<1)
    assert.deepEqual([uphill.loss,shallow.loss,hit(profile,18,24,true,{}).loss],[85,85,85])
  })
}
