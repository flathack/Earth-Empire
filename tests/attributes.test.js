import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'
import {attributes,line,quote} from '../web/attributes.js'
import {kernel} from '../web/kernel.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {playerView,updateVision} from '../src/visibility.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {siege} from './helpers/siege.js'

const tick=(g,n)=>{for(let i=0;i<n;i++)step(g)}
const own=(g,type)=>g.entities.find(e=>e.type===type&&e.owner===0)
const order=(g,e,kind,type='attribute')=>command(g,0,{type,kind,ids:[e.id]})
function save(game){
  const fog=updateVision(game)
  return {version:1,game,fog,seats:['a','b'],replay:recordFrom(game,fog)}
}

for(const profile of ['EE','AoC']){
  test(profile+' training, university-independent upgrades and a paid line improvement survive replay',()=>{
    const game=createGame(2,{profile,startEpoch:4,stock:'deathmatch'})
    const p=game.players[0],site=own(game,'barracks')
    const soldiers=game.entities.filter(e=>e.owner===0&&e.type==='soldier')
    assert.ok(soldiers.every(e=>e.unit==='phalanx'))
    soldiers[0].hp=77
    const data=save(game),before=structuredClone(p)
    const send=(e,type,kind)=>{
      const cmd={ids:[e.id],type,kind}
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    send(site,'train','phalanx')
    send(soldiers[0],'attribute','health')
    assert.equal(order(game,soldiers[1],'health'),'invalid')
    assert.equal(before.food-p.food,90)
    assert.equal(before.iron-p.iron,90)
    assert.deepEqual(p.tech,before.tech)
    assert.deepEqual(p.upgrades,before.upgrades)
    tick(game,49)
    assert.equal(soldiers[0].maxHp,155)
    data.fog=updateVision(game,data.fog)
    const {payload,format}=encodeMatch(data)
    const saved=JSON.parse(JSON.stringify({...payload,format}))
    checkSave(saved)
    assert.equal(saved.format.components.attributes,2)
    tick(game,15)
    tick(saved.game,15)
    assert.equal(checksum(game),checksum(saved.game))
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    assert.equal(soldiers[0].hp,Math.round(77*178/155))
    assert.equal(soldiers[1].hp,178)
    const doubled=save(structuredClone(game))
    own(doubled.game,'soldier').maxHp+=23
    assert.throws(()=>checkSave(doubled),IncompatibleSave)
    assert.equal(game.entities.at(-1).hp,178)
    assert.equal(game.entities.find(e=>e.owner===1&&e.type==='soldier').maxHp,155)
    assert.equal(playerView(game,1,updateVision(game)[1]).players[0],null)
  })

  test(profile+' pending improvements cross a paid type switch, then affect future recruits exactly once',()=>{
    const g=createGame(2,{profile,startEpoch:2,stock:'deathmatch'})
    const town=own(g,'town'),site=own(g,'barracks')
    assert.equal(command(g,0,{type:'build',ids:[3],kind:'barracks',x:-35,z:32}),null)
    tick(g,300)
    assert.equal(order(g,site,'clubman','train'),null)
    tick(g,64)
    const club=g.entities.at(-1)
    assert.equal(order(g,town,undefined,'advance'),null)
    tick(g,town.queue[0].left)
    assert.equal(order(g,site,'maceman','upgrade'),null)
    tick(g,60)
    assert.equal(order(g,club,'health'),null)
    tick(g,20)
    assert.equal(club.unit,'maceman')
    assert.equal(club.maxHp,150)
    assert.equal(order(g,club,'attack'),'invalid')
    const restored=save(g)
    checkSave(restored)
    tick(g,30)
    assert.equal(club.maxHp,173)
    assert.equal(order(g,site,'maceman','train'),null)
    tick(g,64)
    assert.equal(g.entities.at(-1).maxHp,173)
    assert.equal(own(g,'soldier').maxHp,85)
  })

  test(profile+' each playable type has a valid profile and purchased ranks survive successor changes',()=>{
    const {byId}=catalogue(profile)
    for(const unit of byId.values()){
      if(unit.hero){
        assert.equal(kernel.attribute_profile(unit.object),0,unit.id)
        continue
      }
      assert.ok(kernel.attribute_profile(unit.object))
      const previous=byId.get(unit.previous)
      if(!previous)continue
      assert.equal(line(profile,unit),line(profile,previous))
      for(const kind of attributes){
        const offer=quote(profile,{},previous,kind)
        if(offer)assert.ok(kernel.attribute_steps(unit.object,offer.next)>0,unit.id+'/'+kind)
      }
    }
  })
}

test('bad selection, unknown attributes, unaffordable purchases and legacy orders never mutate state',()=>{
  const game=createGame(),s=own(game,'soldier')
  for(const [e,kind] of [[s,'range'],[s,'arrow'],[s,'unknown'],[s,'__proto__'],[own(game,'town'),'attack'],
    [game.entities.find(e=>e.owner===1&&e.type==='soldier'),'attack']]){
    const before=structuredClone(game)
    assert.ok(order(game,e,kind))
    assert.deepEqual(game,before)
  }
  game.players[0].iron=59
  const before=structuredClone(game)
  assert.equal(order(game,s,'attack'),'resources')
  assert.deepEqual(game,before)
  delete game.attributes
  assert.equal(order(game,s,'attack'),'invalid')
})

test('malformed rank masks and mismatched pending orders cannot load',()=>{
  const game=createGame(),s=own(game,'soldier')
  assert.equal(order(game,s,'health'),null)
  const data=save(game)
  for(const patch of [{levels:3},{levels:2**32+1},{levels:64},{levels:-1},{levels:1.5},
    {unit:'clubman'},{kind:'range'},{left:51},{left:0},{left:1.5}]){
    const copy=structuredClone(data)
    Object.assign(copy.game.players[0].improvements.spearman,patch)
    assert.throws(()=>checkSave(copy),IncompatibleSave)
  }
  delete game.attributes
  delete data.replay.initial.game.attributes
  assert.throws(()=>checkSave(data),IncompatibleSave)
})

test('soldiers in a transport receive the same health adjustment without being unloaded',()=>{
  const g=createGame(),s=own(g,'soldier')
  assert.equal(command(g,0,{type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891}),null)
  tick(g,120)
  assert.equal(order(g,own(g,'dock'),'transport','train'),null)
  tick(g,100)
  const boat=own(g,'boat')
  Object.assign(s,{x:boat.x,z:5,hp:50})
  assert.equal(order(g,s,'health'),null)
  assert.equal(command(g,0,{type:'board',ids:[s.id],target:boat.id}),null)
  tick(g,50)
  assert.deepEqual([boat.passengers[0].hp,boat.passengers[0].maxHp],[58,98])
  checkSave(save(g))
})

test('projectiles retain attack at launch while later shots benefit from improvements',()=>{
  function shot(delay){
    const {game,gun,site}=siege()
    const original=gun.order
    gun.order=null
    assert.equal(order(game,gun,'attack'),null)
    tick(game,delay)
    gun.order=original
    step(game)
    assert.equal(game.projectiles.length,1)
    checkSave(save(game))
    tick(game,5)
    return site.hp
  }
  assert.equal(shot(48),45)
  assert.ok(shot(50)<45)
})

test('attack and shock armour modify the real hit while ordinary training stays separate',()=>{
  function duel(stat,owner){
    const game=createGame(2,{startEpoch:1})
    const [a,b]=game.players.map((_,i)=>game.entities.find(e=>e.owner===i&&e.type==='soldier'))
    if(stat)assert.equal(command(game,owner,{type:'attribute',ids:[owner?b.id:a.id],kind:stat}),null)
    tick(game,50)
    Object.assign(a,{x:20,z:20})
    Object.assign(b,{x:20.8,z:20})
    assert.equal(command(game,0,{type:'attack',ids:[a.id],target:b.id}),null)
    step(game)
    return b.maxHp-b.hp
  }
  const base=duel()
  assert.ok(base>0)
  assert.ok(duel('attack',0)>base)
  assert.ok(duel('shock',1)<base)
})

test('speed increases actual walking distance and ranged training changes fire eligibility',()=>{
  function walk(improve){
    const game=createGame(),s=own(game,'soldier')
    if(improve)assert.equal(order(game,s,'speed'),null)
    tick(game,50)
    Object.assign(s,{x:20,z:20})
    assert.equal(command(game,0,{type:'move',ids:[s.id],x:30,z:20}),null)
    step(game)
    return s.x-20
  }
  assert.ok(Math.abs(walk(true)/walk(false)-1.10)<1e-8)
  const {game,gun}=siege('EE','trench-mortar',13)
  const attack=gun.order
  gun.order=null
  assert.equal(order(game,gun,'range'),null)
  tick(game,50)
  gun.order=attack
  step(game)
  assert.equal(game.projectiles?.length,1)
  checkSave(save(game))
  const copy=save(game)
  copy.game.projectiles[0].levels=2
  assert.throws(()=>checkSave(copy),IncompatibleSave)
})

test('a shared line budget counts armour once and blocks a third rank before payment',()=>{
  const game=createGame(2,{stock:'deathmatch',startEpoch:1}),s=own(game,'soldier')
  for(const kind of ['attack','attack','health','speed','arrow','shock']){
    assert.equal(order(game,s,kind),null)
    tick(game,50)
    if(kind==='health'){
      const before=structuredClone(game)
      assert.equal(order(game,s,'attack'),'invalid')
      assert.deepEqual(game,before)
    }
  }
  const before=structuredClone(game)
  assert.equal(order(game,s,'health'),'invalid')
  assert.deepEqual(game,before)
})

for(const profile of ['EE','AoC'])test(profile+' all paid land successors transfer ranks, damage and pending recruitment once',()=>{
  const {byId,range,cavalry}=catalogue(profile)
  let checked=0
  for(const next of byId.values()){
    const base=byId.get(next.previous)
    if(!base||!kernel.attribute_profile(base.object)||!kernel.attribute_profile(next.object))continue
    const game=createGame(2,{profile,startEpoch:base.from,stock:'deathmatch'})
    const kind=cavalry.includes(next)?'stable':['ram','stone-launcher','field-gun','siege-tower'].includes(next.gear)?'siege':range.includes(next)?'archery':'barracks'
    const build=(x,z)=>{
      assert.equal(command(game,0,{type:'build',ids:[3],kind,x,z}),null,next.id)
      const site=game.entities.at(-1)
      for(let i=0;i<500&&site.buildLeft;i++)step(game)
      assert.equal(site.buildLeft,0,next.id)
      return site
    }
    const a=own(game,kind)??build(-16,9),b=build(-35,32)
    assert.equal(order(game,a,base.id,'train'),null,next.id)
    tick(game,base.ticks)
    const veteran=game.entities.at(-1)
    assert.equal(veteran.unit,base.id)
    assert.equal(order(game,veteran,'health'),null)
    tick(game,50)
    const prior=base.hp+Math.round(base.hp*.15)
    assert.equal(veteran.maxHp,prior)
    veteran.hp=Math.floor(prior*.6)
    const injured=veteran.hp
    // Isolate type transfer here. progression.test.js pays every epoch separately.
    const count=Math.floor(next.upgrade.ticks/base.ticks)+1
    for(let i=0;i<count;i++)assert.equal(order(game,b,base.id,'train'),null,next.id)
    game.players[0].epoch=next.from
    assert.equal(order(game,a,next.id,'upgrade'),null,next.id)
    tick(game,next.upgrade.ticks-1)
    assert.equal(veteran.unit,base.id)
    assert.equal(b.queue.at(-1).unit,base.id)
    const {payload,format}=encodeMatch(save(game))
    const loaded=JSON.parse(JSON.stringify({...payload,format}))
    checkSave(loaded)
    step(game)
    step(loaded.game)
    const max=next.hp+Math.round(next.hp*.15)
    assert.deepEqual([veteran.unit,veteran.hp,veteran.maxHp],[next.id,Math.round(injured*max/prior),max])
    assert.equal(b.queue.at(-1).unit,next.id)
    assert.deepEqual(b.queue.at(-1).paid,base.price)
    assert.equal(order(game,a,next.id,'train'),null)
    assert.equal(order(loaded.game,loaded.game.entities.find(e=>e.id===a.id),next.id,'train'),null)
    const end=Math.max(next.ticks,count*base.ticks-next.upgrade.ticks)
    tick(game,end)
    tick(loaded.game,end)
    assert.equal(checksum(game),checksum(loaded.game))
    assert.equal(game.players[0].upgrades.filter(id=>id===next.id).length,1)
    const trained=game.entities.filter(e=>e.owner===0&&e.unit===next.id&&e.id>veteran.id)
    assert.equal(trained.length,count+1,next.id)
    assert.ok(trained.every(e=>e.hp===max&&e.maxHp===max))
    checked++
  }
  assert.equal(checked,profile==='EE'?38:39)
})

for(const profile of ['EE','AoC'])test(profile+' mounted v2 health, costs, independent lines and legacy rejection',()=>{
  const game=createGame(2,{profile,startEpoch:4,stock:'deathmatch'})
  const p=game.players[0],worker=own(game,'villager')
  assert.equal(command(game,0,{type:'build',ids:[worker.id],kind:'archery',x:-16,z:9}),null)
  tick(game,200)
  const site=own(game,'archery')
  for(const kind of ['elephant-archer','chariot-archer'])assert.equal(order(game,site,kind,'train'),null)
  tick(game,156)
  const elephant=game.entities.find(e=>e.unit==='elephant-archer')
  const chariot=game.entities.find(e=>e.unit==='chariot-archer')
  const {food,gold,wood}=p,data=save(game)
  const cmd={type:'attribute',ids:[elephant.id],kind:'health'}
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  assert.deepEqual([p.food,p.gold,p.wood],[food-120,gold-80,wood])
  tick(game,25)
  checkSave(data)
  const old=structuredClone(data)
  old.game.attributes=old.replay.initial.game.attributes=1
  assert.throws(()=>checkSave(old),IncompatibleSave)
  tick(game,25)
  assert.equal(elephant.maxHp,690)
  assert.equal(chariot.maxHp,180)
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  assert.equal(order(game,chariot,'shock'),'invalid')
  assert.equal(order(game,chariot,'speed'),null)
  assert.deepEqual([p.wood,p.gold],[wood-75,gold-80-57])
})
