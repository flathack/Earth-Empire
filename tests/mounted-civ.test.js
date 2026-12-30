import test from 'node:test'
import assert from 'node:assert/strict'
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
function range(profile,startEpoch,bits){
  const game=createGame(2,{profile,startEpoch,civilizations:'custom',stock:'deathmatch'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  const mask=bits.reduce((n,id)=>n|(1<<id),0)
  for(const i of [0,1]){
    submit(i,{type:'civilization',choice:{profile,preset:0,version:i?1:7,mask:i?1:mask}})
  }
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  const live=room.data.game
  const order=cmd=>send(room.data,0,cmd)
  order({type:'build',ids:[3],kind:'archery',x:-16.124,z:9.125})
  tick(live,200)
  const site=own(live,'archery')
  const issue=(type,kind)=>order({type,kind,ids:[site.id]})
  return {game:live,data:room.data,site,order,issue}
}

for(const profile of ['EE','AoC']){
  test(profile+' mounted bonuses apply to three mounts but not to foot archers or throwers',()=>{
    for(const [epoch,kind,ticks,price,hp,stride] of [
      [4,'elephant-archer',56,{food:96,gold:64},750,.54],
      [4,'chariot-archer',53,{wood:48,gold:36},225,.54],
      [6,'cavalry-archer',53,{wood:48,gold:36},344,.54],
      [4,'bowman',76,{wood:40,gold:30},95,.45],
      [4,'javelin',76,{wood:40,gold:30},130,.45],
      [5,'pilum',76,{wood:40,gold:30},155,.45]
    ]){
      const {game,data,site,order,issue}=range(profile,epoch,[19,20,21,24])
      issue('train',kind)
      assert.deepEqual(site.queue[0].paid,price)
      assert.equal(site.queue[0].total,ticks)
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

  test(profile+' mounted attack, reach and piercing protection combine with paid ranks',()=>{
    const {game,data,issue,order}=range(profile,4,[22,23,25])
    issue('train','chariot-archer')
    tick(game,76)
    const unit=game.entities.at(-1)
    for(const rank of [0,1]){
      if(rank){
        for(const kind of ['attack','range','pierce']){
          order({type:'attribute',ids:[unit.id],kind})
          tick(game,kernel.attribute_ticks())
        }
      }
      verify(data)
      for(const extra of [0,.001]){
        const duel=structuredClone(game)
        const shooter=duel.entities.find(e=>e.id===unit.id),victim=own(duel,'villager',1)
        Object.assign(shooter,{x:-25,z:20})
        Object.assign(victim,{x:-25+(rank?5.52:4.8)+.35+extra,z:20})
        const log={game:duel,replay:recordFrom(duel,updateVision(duel))}
        send(log,0,{type:'attack',ids:[shooter.id],target:victim.id})
        step(duel)
        assert.equal(victim.maxHp-victim.hp,extra?0:rank?24:20)
        assert.equal(checksum(replay(log.replay,duel.tick)),checksum(duel))
      }
      const duel=structuredClone(game)
      const target=duel.entities.find(e=>e.id===unit.id),enemy=own(duel,'soldier',1)
      assert.equal(enemy.unit,'phalanx')
      Object.assign(target,{x:-25,z:20})
      Object.assign(enemy,{x:-24.2,z:20})
      const log={game:duel,replay:recordFrom(duel,updateVision(duel))}
      send(log,1,{type:'attack',ids:[enemy.id],target:target.id})
      step(duel)
      // Phalanx hits the chariot family for 24 before protection.
      assert.equal(target.maxHp-target.hp,24-(rank?6:5))
      assert.equal(checksum(replay(log.replay,duel.tick)),checksum(duel))
    }
  })

  test(profile+' paid chariot queue upgrades in epoch VI and refunds its original price',()=>{
    const {game,data,site,issue,order}=range(profile,5,[19,20,24])
    order({type:'build',ids:[3],kind:'barracks',x:-35,z:32})
    tick(game,300)
    issue('train','chariot-archer')
    tick(game,53)
    const chariot=game.entities.at(-1),p=game.players[0]
    order({type:'attribute',kind:'health',ids:[chariot.id]})
    const town=own(game,'town')
    order({type:'advance',ids:[town.id]})
    tick(game,town.queue[0].total)
    assert.equal(p.epoch,6)
    assert.equal(chariot.maxHp,259)
    issue('upgrade','cavalry-archer')
    assert.deepEqual(site.queue[0].paid,{wood:80,gold:80})
    issue('train','chariot-archer')
    tick(game,116)
    assert.deepEqual([chariot.unit,chariot.maxHp],['cavalry-archer',395])
    const job=site.queue[0]
    assert.deepEqual([job.trainedAs,job.unit,job.total,job.paid],['chariot-archer','cavalry-archer',53,{wood:48,gold:36}])
    verify(data)
    const forged=structuredClone(data)
    own(forged.game,'archery').queue[0].paid.wood++
    assert.throws(()=>checkSave(forged),IncompatibleSave)
    const {wood,gold}=p
    issue('cancel','soldier')
    assert.deepEqual([p.wood-wood,p.gold-gold],[48,36])
    issue('train','cavalry-archer')
    tick(game,53)
    assert.deepEqual([game.entities.at(-1).unit,game.entities.at(-1).maxHp],['cavalry-archer',395])
    verify(data)
  })
}
