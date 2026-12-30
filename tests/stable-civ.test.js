import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'
import {kernel} from '../web/kernel.js'

const sword=[0,0,63*2**24],spear=[0,0,3*2**30,15]
const own=(g,type,owner=0)=>g.entities.find(e=>e.type===type&&e.owner===owner)
const tick=(g,n)=>{while(n-->0)step(g)}
function send(data,cmd,player=0){
  assert.equal(command(data.game,player,cmd),null,JSON.stringify(cmd))
  recordOrder(data,player,data.replay.orders.length+1,cmd)
}
function verify(data){
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(data.game))
  return saved
}
function start(profile,startEpoch,mask,version=20){
  const initial=createGame(2,{profile,startEpoch,civilizations:'custom',stock:'deathmatch'})
  const data={game:initial,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  submit(0,{type:'civilization',choice:{profile,preset:0,version,mask}})
  submit(1,{type:'civilization',choice:{profile,preset:0,version:1,mask:1}})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  const game=room.data.game
  const order=cmd=>send(room.data,cmd)
  order({type:'build',ids:[3],kind:'stable',x:-16.125,z:9.25})
  tick(game,200)
  const site=own(game,'stable')
  const issue=(type,kind)=>order({type,kind,ids:[site.id]})
  return {game,data:room.data,site,order,issue}
}

for(const profile of ['EE','AoC']){
  test(profile+' stable discounts, speed and health respect separate groups and legacy masks',()=>{
    for(const [mask,epoch,kind,ticks,food,gold,hp,speed,version] of [
      [sword,3,'horseman',60,48,48,288,.96],
      [sword,4,'war-elephant',67,96,64,720,.60],
      [sword,5,'cataphract',60,48,48,528,.96],
      [sword,7,'royal-cuirassier',60,48,48,726,.96],
      [sword,9,'imperial-cuirassier',60,48,48,786,.96],
      [spear,4,'spear-cavalry',60,48,48,348,.96],
      [spear,6,'knight',60,48,48,480,.96],
      [spear,4,'war-elephant',96,120,80,600,.5],
      [sword,4,'spear-cavalry',86,60,60,290,.8],
      [[0,0,3*2**30],4,'spear-cavalry',60,48,48,290,.8],
      [[0,0,2**23],4,'horseman',86,60,60,240,.8,19],
      [39*2**19,5,'persian-cavalry',56,44,44,281,.96,7],
      [39*2**19,7,'carabineer',60,56,52,531,.96,7],
      [39*2**19,9,'dragoon',60,56,52,600,.96,7],
      [39*2**19,4,'war-elephant',96,120,80,600,.5,7]
    ]){
      const {game,data,site,order,issue}=start(profile,epoch,mask,version)
      const p=game.players[0],before=[p.food,p.gold]
      issue('train',kind)
      assert.deepEqual(site.queue[0].paid,{food,gold},kind)
      assert.deepEqual([p.food+food,p.gold+gold],before,kind)
      assert.equal(site.queue[0].total,ticks,kind)
      tick(game,ticks)
      const unit=game.entities.at(-1),ids=[unit.id]
      assert.deepEqual([unit.unit,unit.hp,unit.maxHp],[kind,hp,hp])
      order({type:'move',ids,x:-25.26,z:20.732})
      tick(game,120)
      const {x,z}=unit
      order({type:'move',ids,x:-14.26,z:24.732})
      step(game)
      assert.ok(Math.abs(Math.hypot(unit.x-x,unit.z-z)-speed)<1e-9,kind)
      verify(data)
    }
  })

  test(profile+' cavalry attack stacks with paid ranks and armor mitigates incoming hits',()=>{
    for(const [mask,kind,enemy,hit,loss] of [
      [sword,'horseman','bowman',31,2],
      [spear,'spear-cavalry','maceman',41,7]
    ]){
      const {game,data,issue,order}=start(profile,4,mask)
      issue('train',kind)
      tick(game,60)
      order({type:'attribute',ids:[game.entities.at(-1).id],kind:'attack'})
      tick(game,kernel.attribute_ticks())
      verify(data)
      for(const defend of [false,true]){
        const duel=structuredClone(game)
        const unit=duel.entities.at(-1),other=own(duel,defend?'soldier':'villager',1)
        if(defend)equip(other,catalogue(profile).byId.get(enemy))
        Object.assign(unit,{x:-25,z:20})
        Object.assign(other,{x:-24.2,z:20})
        const [actor,target]=defend?[other,unit]:[unit,other]
        const log={game:duel,replay:recordFrom(duel,updateVision(duel))}
        send(log,{type:'attack',ids:[actor.id],target:target.id},actor.owner)
        step(duel)
        assert.equal(target.maxHp-target.hp,defend?loss:hit,kind)
        assert.equal(checksum(replay(log.replay,duel.tick)),checksum(duel))
      }
    }
  })

  test(profile+' line upgrades carry paid health to wounded passengers and keep the original recruitment payment',()=>{
    for(const [mask,epoch,kind,next,cost,maxHp] of [
      [sword,4,'horseman','cataphract',65,607],
      [spear,5,'spear-cavalry','knight',80,552]
    ]){
      const {game,data,site,order,issue}=start(profile,epoch,mask)
      order({type:'build',ids:[3],kind:'barracks',x:-35,z:32})
      order({type:'build',ids:[4],kind:'dock',x:-12.12345,z:4.23891})
      tick(game,300)
      order({type:'train',ids:[own(game,'dock').id],kind:'transport'})
      tick(game,100)
      issue('train',kind)
      tick(game,60)
      verify(data)
      const unit=game.entities.at(-1),boat=own(game,'boat'),town=own(game,'town')
      Object.assign(unit,{x:boat.x,z:5,hp:unit.maxHp/2})
      data.replay=recordFrom(game,updateVision(game))
      order({type:'attribute',ids:[unit.id],kind:'health'})
      order({type:'board',ids:[unit.id],target:boat.id})
      order({type:'advance',ids:[town.id]})
      tick(game,town.queue[0].total)
      const passenger=boat.passengers[0],{hp,maxHp:before}=passenger
      assert.equal(before,mask===sword?331:401)
      assert.equal(hp,Math.round(before/2))
      issue('upgrade',next)
      assert.deepEqual(site.queue[0].paid,{food:cost,gold:cost})
      issue('train',kind)
      tick(game,100)
      assert.deepEqual([passenger.unit,passenger.hp,passenger.maxHp],[next,Math.round(hp*maxHp/before),maxHp])
      const job=site.queue[0]
      assert.deepEqual([job.trainedAs,job.unit,job.total,job.paid],[kind,next,60,{food:48,gold:48}])
      const saved=verify(data)
      for(const tamper of [
        g=>own(g,'stable').queue[0].paid.gold++,
        g=>own(g,'stable').queue[0].total++,
        g=>own(g,'boat').passengers[0].maxHp++,
        g=>g.players[0].civilization.version=19
      ]){
        const bad=structuredClone(saved)
        tamper(bad.game)
        assert.throws(()=>checkSave(bad),IncompatibleSave)
      }
      const p=game.players[0],{food,gold}=p
      issue('cancel','soldier')
      assert.deepEqual([p.food-food,p.gold-gold],[48,48])
      verify(data)
    }
  })

  test(profile+' converted cavalry adopts the new owner’s bonus with proportional injuries',()=>{
    for(const [mask,kind,base] of [[sword,'war-elephant',600],[spear,'spear-cavalry',290]]){
      const {game,order}=start(profile,4,mask)
      order({type:'build',ids:[3],kind:'temple',x:-10.125,z:8.25})
      tick(game,300)
      order({type:'train',kind:'priest',ids:[own(game,'temple').id]})
      tick(game,90)
      const priest=own(game,'priest'),unit=own(game,'soldier',1)
      equip(unit,catalogue(profile).byId.get(kind))
      Object.assign(unit,{x:-24,z:20,hp:base/2})
      Object.assign(priest,{x:-25,z:20})
      const log={game,replay:recordFrom(game,updateVision(game))}
      send(log,{type:'convert',target:unit.id,ids:[priest.id]})
      tick(game,kernel.faith_delay(false))
      assert.deepEqual([unit.owner,unit.hp,unit.maxHp],[0,base*.6,base*1.2])
      assert.equal(checksum(replay(log.replay,game.tick)),checksum(game))
    }
  })
}

for(const profile of ['EE','AoC'])test(profile+' discounted carabineers refit aboard a ferry at epoch IX',()=>{
  const {game,data,site,order,issue}=start(profile,8,39*2**19,7)
  order({type:'build',ids:[3],kind:'barracks',x:-35,z:32})
  order({type:'build',ids:[4],kind:'dock',x:-12.12345,z:4.23891})
  tick(game,300)
  order({type:'train',ids:[own(game,'dock').id],kind:'transport'})
  tick(game,100)
  issue('train','carabineer')
  tick(game,60)
  const unit=game.entities.at(-1),boat=own(game,'boat'),town=own(game,'town')
  order({type:'move',ids:[unit.id],x:boat.x,z:5})
  tick(game,80)
  order({type:'board',ids:[unit.id],target:boat.id})
  order({type:'advance',ids:[town.id]})
  tick(game,town.queue[0].total)
  assert.equal(boat.passengers[0]?.unit,'carabineer')
  issue('upgrade','dragoon')
  assert.deepEqual(site.queue[0].paid,{food:120,gold:120})
  issue('train','carabineer')
  tick(game,119)
  verify(data)
  assert.equal(boat.passengers[0].unit,'carabineer')
  tick(game,1)
  assert.equal(boat.passengers[0].unit,'dragoon')
  assert.equal(boat.passengers[0].maxHp,600)
  const job=site.queue[0]
  assert.deepEqual([job.trainedAs,job.unit,job.total,job.paid],['carabineer','dragoon',60,{food:56,gold:52}])
  verify(data)
  issue('cancel','soldier')
  verify(data)
})
