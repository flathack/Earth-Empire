import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {createGame,command,step,effectiveRange} from '../src/sim.js'
import {recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {damage} from '../src/damage.js'
import {siegeById} from '../web/siege.js'

const tick=(game,n)=>{while(n-->0)step(game)}
function verify(data){
  checkSave(structuredClone(data))
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
}

function workshop(profile,startEpoch,firstBit){
  const game=createGame(2,{profile,startEpoch,civilizations:'custom',stock:'deathmatch'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  // Time, cost, speed, attack, range and HP. Armor is probed separately.
  submit(0,{type:'civilization',choice:{profile,preset:0,version:10,mask:[0,63*2**(firstBit-32)]}})
  submit(1,{type:'civilization',choice:{profile,preset:0,version:1,mask:1}})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  const live=room.data.game
  function send(player,cmd){
    assert.equal(command(live,player,cmd),null,JSON.stringify(cmd))
    recordOrder(room.data,player,room.data.replay.orders.length+1,cmd)
  }
  send(0,{type:'build',kind:'siege',ids:[3,4,5,6],x:-19.79166,z:7.61284})
  const site=live.entities.at(-1)
  send(1,{type:'build',ids:[27,28,29,30],kind:'wall',x:-13,z:7})
  const wall=live.entities.at(-1)
  while((site.buildLeft||wall.buildLeft)&&live.tick<300)step(live)
  const issue=(type,kind)=>send(0,{type,kind,ids:[site.id]})
  return {game:live,data:room.data,site,wall,issue,send}
}

for(const profile of ['EE','AoC']){
  for(const [firstBit,unit,other,price,hp,range,hit,speed] of [
    [45,'catapult','stone-thrower',120,208,8.4,371,.25],
    [52,'stone-thrower','catapult',128,225,6,78,.24],
  ]){
    test(profile+' discounted '+unit+' orders, projectile impact and replay',()=>{
      const {game,data,site,wall,issue,send}=workshop(profile,4,firstBit)
      const player=game.players[0],{wood,gold}=player
      issue('train',other)
      assert.deepEqual(site.queue[0].paid,siegeById.get(other).price)
      assert.equal(site.queue[0].total,100)
      issue('cancel','soldier')
      issue('train',unit)
      assert.deepEqual([wood-player.wood,gold-player.gold],[price,price])
      assert.deepEqual(site.queue[0].paid,{wood:price,gold:price})
      assert.equal(site.queue[0].total,70)
      verify(data)
      const forged=structuredClone(data)
      forged.game.entities.find(e=>e.id===site.id).queue[0].paid.gold++
      assert.throws(()=>checkSave(forged),IncompatibleSave)
      tick(game,70)
      const gun=game.entities.at(-1),before=wall.hp
      assert.deepEqual([gun.unit,gun.hp,gun.maxHp],[unit,hp,hp])
      assert.equal(effectiveRange(game,gun,siegeById.get(unit)),range)
      send(0,{type:'attack',ids:[gun.id],target:wall.id})
      while(!gun.shot&&game.tick<550)step(game)
      const shot=game.projectiles[0]
      assert.equal(shot.unit,unit)
      verify(data)
      tick(game,shot.due-game.tick)
      assert.equal(before-wall.hp,hit)
      send(0,{type:'move',ids:[gun.id],x:-25.26,z:20.732})
      tick(game,120)
      const {x,z}=gun
      send(0,{type:'move',ids:[gun.id],x:-14.26,z:24.732})
      step(game)
      assert.ok(Math.abs(Math.hypot(gun.x-x,gun.z-z)-speed)<1e-9)
      verify(data)
    })
  }
  test(profile+' siege and field armor only shield their own group',()=>{
    for(const [attacker,target,base,adjusted,bit,other] of [[17,104,9,7,51,58],[24,14,11,10,58,51]]){
      const hit=id=>damage(profile,attacker,target,{defenseMask:[0,2**(id-32)]})
      assert.equal(hit(bit),adjusted)
      assert.equal(hit(other),base)
    }
  })
}
