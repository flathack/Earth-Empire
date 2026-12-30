import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {footprint} from '../web/construction.js'
import {points,choiceVersion} from '../web/civilizations.js'

const range=2**23
const choice=profile=>({profile,preset:0,version:19,mask:[0,0,range]})

function duel(profile,bonusOwner){
  const game=createGame(2,{profile,civilizations:'custom'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  for(const i of [0,1])submit(i,{type:'civilization',choice:i===bonusOwner?choice(profile):{profile,preset:0,version:1,mask:1}})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  return room.data
}

function engage(data,hunt,reach){
  const {game}=data
  const citizen=game.entities.find(e=>e.owner===0&&e.type==='villager')
  const target=game.entities.find(e=>hunt?e.type==='deer':e.type==='villager'&&e.owner===1)
  Object.assign(citizen,{x:0,z:10})
  Object.assign(target,{x:reach+footprint(target),z:10})
  if(hunt)target.home=target.x
  data.fog=updateVision(game)
  data.replay=recordFrom(game,data.fog)
  const cmd={type:hunt?'gather':'attack',ids:[citizen.id],target:target.id}
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  step(game)
  return {citizen,target}
}

function reload(data){
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  return saved.game
}

test('citizen range shares the civilian surcharge, independent of economy bonuses',()=>{
  assert.equal(choiceVersion([0,0,range]),19)
  assert.equal(points([0,0,range]),2)
  assert.equal(points([2**6,0,range]),5)
  assert.equal(points([1,0,range]),13)
})

for(const profile of ['EE','AoC']){
  for(const hunt of [false,true])for(const bonus of [false,true]){
    const reach=bonus?2.7:2
    test(profile+' citizen '+(hunt?'hunt':'attack')+' fires at '+reach+' m from the target edge only for the correct owner',()=>{
      const data=duel(profile,bonus?0:1),{game}=data
      assert.equal(game.ballistics,2)
      const {citizen,target}=engage(data,hunt,reach)
      assert.equal(citizen.x,0)
      assert.equal(citizen.cooldown,4)
      assert.equal(citizen.shot.target,target.id)
      assert.equal(citizen.shot.tick,game.tick)
      assert.ok(target.hp<target.maxHp)
      assert.ok(!game.projectiles?.length)
      const first=target.hp
      const restored=reload(data)
      for(let i=0;i<4;i++){
        step(game)
        step(restored)
        if(i<3)assert.equal(target.hp,first)
      }
      assert.ok(target.hp<first)
      assert.equal(checksum(restored),checksum(game))
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
      const outside=engage(duel(profile,bonus?0:1),hunt,reach+.001)
      assert.equal(outside.target.hp,outside.target.maxHp)
      assert.equal(outside.citizen.cooldown,0)
      assert.ok(outside.citizen.x>0)
    })
  }

  test(profile+' hunters must walk to the carcass before collecting meat',()=>{
    const data=duel(profile,0),{game}=data
    const {citizen,target}=engage(data,true,2.7)
    while(target.type==='deer'&&game.tick<30)step(game)
    assert.equal(target.type,'carcass')
    assert.equal(target.hp,120)
    assert.ok(!citizen.load)
    const gap=()=>Math.hypot(citizen.x-target.x,citizen.z-target.z)-footprint(target)
    assert.ok(gap()>.7)
    step(game)
    assert.ok(!citizen.load)
    assert.ok(citizen.x>0)
    while(!citizen.load&&game.tick<80)step(game)
    assert.ok(citizen.load>0)
    assert.ok(gap()<=.7+1e-8)
    assert.equal(target.hp+citizen.load,120)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })

  test(profile+' legacy ballistics keep short citizen reach and ten-tick cooldown after reload',()=>{
    for(const hunt of [false,true])for(const distance of [.7,.701]){
      const game=createGame(2,{profile})
      game.ballistics=1
      const data={game,version:1,seats:['a','b']}
      const {citizen,target}=engage(data,hunt,distance)
      assert.equal(citizen.cooldown,distance===.7?10:0)
      assert.equal(target.hp<target.maxHp,distance===.7)
      assert.equal(citizen.shot,undefined)
      const restored=reload(data)
      for(let i=0;i<10;i++){step(game);step(restored)}
      assert.equal(checksum(restored),checksum(game))
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    }
  })
}

test('range choices cannot be loaded with an older weapon revision',()=>{
  const data=duel('EE',0)
  data.game.ballistics=data.replay.initial.game.ballistics=1
  assert.throws(()=>reload(data),/Zivilisation/)
})
