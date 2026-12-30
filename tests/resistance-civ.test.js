import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {updateVision} from '../src/visibility.js'

const tick=(game,n)=>{while(n-->0)step(game)}
const own=(game,owner,type)=>game.entities.find(e=>e.owner===owner&&e.type===type)
function encounter(profile,resistant,epoch=2){
  const game=createGame(2,{profile,startEpoch:epoch,civilizations:'custom',stock:'deathmatch'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  // Switch the bonus between attacker and defender to isolate its direction.
  for(const i of [0,1]){
    const choice={profile,preset:0,...(i===Number(resistant)?{version:13,mask:[0,0,64]}:{version:1,mask:1})}
    submit(i,{type:'civilization',choice})
  }
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  const live=room.data.game
  assert.equal(command(live,0,{type:'build',ids:[own(live,0,'villager').id],kind:'temple',x:-10.125,z:8.25}),null)
  tick(live,300)
  assert.equal(command(live,0,{type:'train',ids:[own(live,0,'temple').id],kind:'priest'}),null)
  tick(live,90)
  const priest=own(live,0,'priest'),target=own(live,1,epoch===2?'soldier':'barracks')
  Object.assign(priest,{x:target.x-3,z:target.z})
  room.data.fog=updateVision(live)
  room.data.replay=recordFrom(live,room.data.fog)
  function send(type){
    const cmd={type,ids:[priest.id],...(type==='convert'?{target:target.id}:{})}
    assert.equal(command(live,0,cmd),null)
    recordOrder(room.data,0,room.data.replay.orders.length+1,cmd)
  }
  send('convert')
  return {game:live,data:room.data,priest,target,send}
}

for(const profile of ['EE','AoC']){
  for(const resistant of [false,true])test(profile+' conversion replay with resistance on the '+(resistant?'defender':'attacker'),()=>{
    const {game,data,priest,target}=encounter(profile,resistant)
    const delay=resistant?45:30
    assert.deepEqual([priest.order.left,priest.cooldown],[delay,delay+60])
    const saved=JSON.parse(JSON.stringify(data))
    checkSave(saved)
    const bad=structuredClone(saved)
    own(bad.game,0,'priest').order.left++
    assert.throws(()=>checkSave(bad),IncompatibleSave)
    const forged=structuredClone(saved)
    own(forged.game,0,'priest').order.defender=0
    assert.throws(()=>checkSave(forged),IncompatibleSave)
    tick(game,delay-1)
    assert.equal(target.owner,1)
    step(game)
    assert.deepEqual([target.owner,priest.cooldown],[0,60])
    tick(saved.game,delay)
    assert.equal(checksum(saved.game),checksum(game))
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    checkSave(data)
  })
  test(profile+' interrupted resistant conversion retains recovery and rejects inflated saves',()=>{
    const {game,data,priest,target,send}=encounter(profile,true)
    tick(game,3)
    send('stop')
    assert.deepEqual([priest.order,priest.cooldown],[null,102])
    checkSave(data)
    const bad=structuredClone(data)
    own(bad.game,0,'priest').cooldown=106
    assert.throws(()=>checkSave(bad),IncompatibleSave)
    tick(game,102)
    assert.deepEqual([target.owner,priest.cooldown],[1,0])
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })
  test(profile+' resistance also protects buildings after conversion research',()=>{
    const {game,data,priest,target}=encounter(profile,true,9)
    assert.equal(priest.order.left,45)
    tick(game,44)
    assert.equal(target.owner,1)
    step(game)
    assert.equal(target.owner,0)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    checkSave(data)
  })
}
