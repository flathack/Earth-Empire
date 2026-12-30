import test from 'node:test'
import assert from 'node:assert/strict'
import {damage} from '../src/damage.js'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'
import {configure} from '../src/lobby.js'
import {createGame,command,step} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {kernel} from '../web/kernel.js'

const own=(game,type,owner=0)=>game.entities.find(e=>e.owner===owner&&e.type===type)
const tick=(game,n)=>{while(n-->0)step(game)}
function send(data,player,cmd){
  assert.equal(command(data.game,player,cmd),null,JSON.stringify(cmd))
  recordOrder(data,player,data.replay.orders.length+1,cmd)
}
function verify(data){
  checkSave(structuredClone(data))
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
}
function camp(profile,startEpoch,bits,kind='barracks'){
  const game=createGame(2,{profile,startEpoch,civilizations:'custom',stock:'deathmatch'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  const mask=[0,0]
  for(const bit of bits)mask[bit>>>5]+=2**(bit%32)
  for(const i of [0,1]){
    submit(i,{type:'civilization',choice:{profile,preset:0,version:i?1:8,mask:i?1:mask}})
  }
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  const live=room.data.game
  const order=cmd=>send(room.data,0,cmd)
  order({type:'build',ids:[3],kind,x:-16.124,z:9.125})
  tick(live,200)
  const site=own(live,kind)
  const issue=(type,kind)=>order({type,kind,ids:[site.id]})
  return {game:live,data:room.data,site,order,issue}
}

for(const profile of ['EE','AoC']){
  test(profile+' ranged infantry bonuses cover all four linked groups and both training sites',()=>{
    for(const [epoch,kind,ticks,price,hp,stride,siteType] of [
      [1,'rock-thrower',53,{food:24,gold:24},94,.54],
      [4,'javelin',53,{wood:32,gold:24},163,.54,'archery'],
      [5,'pilum',53,{wood:32,gold:24},194,.54,'archery'],
      [7,'arquebus',56,{food:32,iron:32},338,.54],
      [8,'sharpshooter',140,{food:120,gold:120},394,.54],
      [9,'partisan',56,{food:32,iron:32},406,.54],
      [4,'bowman',76,{wood:40,gold:30},95,.45,'archery'],
      [4,'chariot-archer',76,{wood:60,gold:45},180,.45,'archery'],
      [10,'grenade-launcher',50,{food:55,gold:40},525,.45],
      ...(profile==='AoC'?[[15,'watchman',56,{food:40,iron:40},1500,.54]]:[])
    ]){
      const {game,data,site,order,issue}=camp(profile,epoch,[26,27,28,31,32],siteType)
      if(epoch===7){
        assert.equal(own(game,'soldier').maxHp,338)
        assert.equal(own(game,'soldier',1).maxHp,270)
      }
      issue('train',kind)
      assert.deepEqual(site.queue[0].paid,price,kind)
      assert.equal(site.queue[0].total,ticks,kind)
      tick(game,ticks)
      const soldier=game.entities.at(-1),ids=[soldier.id]
      assert.deepEqual([soldier.unit,soldier.hp,soldier.maxHp],[kind,hp,hp])
      order({type:'move',ids,x:-25.26,z:20.732})
      tick(game,120)
      const {x,z}=soldier
      order({type:'move',ids,x:-14.26,z:24.732})
      step(game)
      assert.ok(Math.abs(Math.hypot(soldier.x-x,soldier.z-z)-stride)<1e-9,kind)
      verify(data)
    }
  })

  test(profile+' arquebus attacks at the improved distance and bit 32 protects against pikes',()=>{
    for(const armor of [false,true]){
      const {game,data,issue,order}=camp(profile,7,armor?[29,30,31,32]:[29,30,31])
      issue('train','arquebus')
      tick(game,80)
      const unit=game.entities.at(-1)
      for(const rank of [0,1]){
        if(rank){
          for(const kind of ['attack','range']){
            order({type:'attribute',ids:[unit.id],kind})
            tick(game,kernel.attribute_ticks())
          }
        }
        verify(data)
        for(const extra of [0,.001]){
          const duel=structuredClone(game)
          const shooter=duel.entities.find(e=>e.id===unit.id),victim=own(duel,'villager',1)
          Object.assign(shooter,{x:-25,z:20})
          Object.assign(victim,{x:-25+(rank?6.9:6)+.35+extra,z:20})
          const log={game:duel,replay:recordFrom(duel,updateVision(duel))}
          send(log,0,{type:'attack',ids:[shooter.id],target:victim.id})
          step(duel)
          assert.equal(victim.maxHp-victim.hp,extra?0:rank?61:53)
          assert.equal(checksum(replay(log.replay,duel.tick)),checksum(duel))
        }
        const duel=structuredClone(game)
        const target=duel.entities.find(e=>e.id===unit.id),enemy=own(duel,'soldier',1)
        equip(enemy,catalogue(profile).byId.get('pikeman'))
        Object.assign(target,{x:-25,z:20})
        Object.assign(enemy,{x:-24.2,z:20})
        const log={game:duel,replay:recordFrom(duel,updateVision(duel))}
        send(log,1,{type:'attack',ids:[enemy.id],target:target.id})
        step(duel)
        assert.equal(target.maxHp-target.hp,armor?16:18)
        assert.equal(checksum(replay(log.replay,duel.tick)),checksum(duel))
      }
    }
  })

  test(profile+' infantry armor applies to weapons without purchasable protection ranks',()=>{
    for(const [object,armor] of [[512,10],[121,9],...(profile==='AoC'?[[788,5]]:[])]){
      const adjusted=damage(profile,28,object,{defenseMask:[0,1]})
      assert.equal(adjusted,damage(profile,28,object,{armor:Math.round(armor*1.2)}))
      assert.ok(adjusted<damage(profile,28,object))
    }
    assert.equal(damage(profile,28,204,{defenseMask:[0,1]}),damage(profile,28,204))
  })

  test(profile+' epoch X refit preserves discounted hand cannon payment and mortar range',()=>{
    const {game,data,site,issue,order}=camp(profile,9,[26,27,30,31,32])
    issue('train','hand-cannon')
    tick(game,56)
    const gun=game.entities.at(-1),p=game.players[0]
    assert.equal(gun.maxHp,438)
    const town=own(game,'town')
    order({type:'advance',ids:[town.id]})
    tick(game,town.queue[0].total)
    assert.equal(p.epoch,10)
    issue('upgrade','trench-mortar')
    assert.deepEqual(site.queue[0].paid,{food:85,gold:85})
    issue('train','hand-cannon')
    tick(game,120)
    assert.deepEqual([gun.unit,gun.maxHp],['trench-mortar',469])
    const job=site.queue[0]
    assert.deepEqual([job.unit,job.total,job.paid],['trench-mortar',56,{food:40,gold:32}])
    verify(data)
    const forged=structuredClone(data)
    own(forged.game,'barracks').queue[0].paid.food++
    assert.throws(()=>checkSave(forged),IncompatibleSave)
    const {food,gold}=p
    issue('cancel','soldier')
    assert.deepEqual([p.food-food,p.gold-gold],[40,32])
    issue('train','trench-mortar')
    assert.deepEqual(site.queue[0].paid,{food:36,gold:28})
    tick(game,56)
    verify(data)
    const target=own(game,'villager',1)
    Object.assign(gun,{x:-30,z:20})
    Object.assign(target,{x:-18.5,z:20})
    Object.assign(own(game,'villager'),{x:-18.5,z:23})
    data.replay=recordFrom(game,updateVision(game))
    order({type:'attack',ids:[gun.id],target:target.id})
    step(game)
    assert.equal(game.projectiles?.[0]?.unit,'trench-mortar')
    verify(data)
  })
}
