import test from 'node:test'
import assert from 'node:assert/strict'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'
import {archery} from '../web/archery.js'
import {setup} from './helpers/lobby.js'
import {settingsFor} from '../web/epochs.js'
import {validChoice,hasBonus,toggleBonus,soloMode,points,presetChoice,presets,choiceVersion} from '../web/civilizations.js'
import {sail} from '../src/fishing.js'
import {citizenSpeed,medicalLabel} from '../web/medicine.js'
import {configure} from '../src/lobby.js'
import {command,step,createGame} from '../src/sim.js'
import {harvestCost} from '../web/research.js'
import {population} from '../web/population.js'
import {updateVision} from '../src/visibility.js'
import {checksum,replay,recordOrder,recordFrom} from '../src/replay.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {kernel} from '../web/kernel.js'

const ready={type:'ready',ready:true},begin={type:'start'}
const pick=(choice,seat)=>({type:'civilization',choice,seat})
const custom=(profile,mask)=>({profile,version:1,mask,preset:0})
const find=(game,type,owner=0)=>game.entities.find(e=>e.type===type&&e.owner===owner)
const run=(game,n)=>{while(n-->0)step(game)}
function match(profile,startEpoch=3,first=custom(profile,presetChoice('EE',3).mask)){
  const game=createGame(2,{profile,startEpoch,civilizations:'custom',stock:'deathmatch'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const send=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  send(0,pick(first))
  send(1,pick(custom(profile,1)))
  send(0,ready)
  send(1,ready)
  send(0,begin)
  checkSave(room.data)
  return room.data
}

test('all eleven-bit combinations use category surcharges exactly once per pair',()=>{
  let accepted=0
  for(let mask=0;mask<2048;mask++){
    const ids=[11,13,9,11,11,9,1,20,25,3,9]
    const count=(a,b)=>ids.slice(a,b).filter((_,i)=>mask&(1<<(a+i))).length
    const e=count(0,6),u=count(6,10)
    const total=ids.reduce((sum,cost,i)=>sum+(mask&(1<<i)?cost:0),0)+3*e*(e-1)+u*(u-1)
    assert.equal(points(mask),total)
    for(const profile of ['EE','AoC'])assert.equal(validChoice({profile,civilizations:'custom'},custom(profile,mask)),total>0&&total<=100)
    if(total>0&&total<=100)accepted++
  }
  assert.equal(accepted,1343)
  for(const context of ['solo','open'])assert.throws(()=>settingsFor({civilizations:'custom'},context))
  assert.throws(()=>settingsFor({civilizations:'other'},'lobby'))
})

test('presets bind to edition and mode, reject forged inputs before WASM coercion',()=>{
  const masks=new Set()
  for(const profile of ['EE','AoC'])for(const [i] of presets[profile].entries()){
    const id=i+1
    const choice=presetChoice(profile,id)
    masks.add(choice.mask)
    assert.ok(points(choice.mask)>=96&&points(choice.mask)<=100)
    const settings={profile,civilizations:'preset'}
    assert.ok(validChoice(settings,choice))
    for(const change of [{profile:profile==='EE'?'AoC':'EE'},{mask:choice.mask^1},{preset:0},
      {version:2},{mask:choice.mask+2**32},{preset:id+2**32},{price:0},{mask:1.75},{mask:null}]){
      assert.ok(!validChoice(settings,{...choice,...change}))
    }
    assert.ok(!validChoice({profile,civilizations:'custom'},choice))
  }
  assert.deepEqual([presets.EE.length,presets.AoC.length,masks.size],[21,24,45])
  // Switching profile from AoC to EE must never expose any AoC civilization power.
  assert.equal(kernel.orbit_version(),3)
  for(let id=1;id<=23;id++){
    assert.equal(kernel.civ_power_id(0,id),0)
    assert.equal(kernel.civ_power_id(1,id),id)
    assert.equal(kernel.civ_power_min_epoch(0,id),0)
    assert.ok(kernel.civ_power_min_epoch(1,id)>=1&&kernel.civ_power_max_epoch(1,id)<=15)
  }
})

for(const profile of ['EE','AoC']){
  test(profile+' combines production, cancellation, research, combat, quota and replay',()=>{
    const data=match(profile),{game}=data
    const player=game.players[0],town=find(game,'town')
    const send=cmd=>{
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    assert.equal(population(game,0).capacity,230)
    assert.equal(population(game,1).capacity,200)
    assert.equal(find(game,'villager').hp,85)
    assert.equal(harvestCost(player,'tree'),1739)
    assert.equal(harvestCost({...player,tech:['research']},'tree'),1478)
    const train={type:'train',ids:[town.id],kind:'villager'}
    send(train)
    assert.deepEqual(town.queue[0],{kind:'villager',total:50,left:50,paid:{food:40}})
    run(game,22)
    send({...train,type:'cancel'})
    assert.equal(player.food,15000)
    send(train)
    run(game,49)
    checkSave(data)
    assert.equal(population(game,0).reserved,1)
    step(game)
    assert.equal(population(game,0).active,7)
    assert.equal(game.entities.at(-1).hp,85)
    send({type:'build',ids:[3],kind:'hospital',x:-10.125,z:8.25})
    run(game,300)
    const hospital=find(game,'hospital')
    send({type:'research',ids:[hospital.id],kind:'citizenCombat1'})
    run(game,60)
    assert.equal(find(game,'villager').maxHp,98)
    checkSave(data)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    const a=find(game,'villager'),b=find(game,'villager',1)
    Object.assign(b,{x:a.x+.6,z:a.z})
    assert.equal(command(game,0,{type:'attack',ids:[a.id],target:b.id}),null)
    step(game)
    assert.equal(b.maxHp-b.hp,30)
    const late=match(profile,15-(profile==='EE'?1:0)).game
    assert.equal(population(late,0).capacity,profile==='AoC'?250:245)
    assert.equal(find(late,'villager').maxHp,163)
  })

  test(profile+' fishing boats share the training cost and keep their HP bonus across refits',()=>{
    const data=match(profile,9),{game}=data,p=game.players[0]
    const send=cmd=>{
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    send({type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891})
    run(game,320)
    const dock=find(game,'dock'),wood=p.wood
    send({type:'train',kind:'boat',ids:[dock.id]})
    assert.equal(dock.queue[0].total,54)
    assert.equal(p.wood,wood-40)
    run(game,54)
    const boat=find(game,'boat')
    assert.equal(boat.maxHp,156)
    send({type:'upgrade',kind:'boat',ids:[dock.id]})
    run(game,kernel.boat_upgrade_ticks())
    assert.equal(boat.maxHp,Math.round(kernel.boat_hp(1)*1.3))
    checkSave(data)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })

  test(profile+' human and computer seat choices survive server restart, votes and ownership are enforced',async t=>{
    const host=await setup(t)
    const a=await host.connect(),b=await host.connect()
    const first=await a.join({lobby:true,count:3,settings:{profile,civilizations:'preset'}})
    const second=await b.join()
    const choice=presetChoice(profile,3)
    await a.reject(ready)
    await a.reject(pick(custom(profile,1)))
    await b.reject(pick(choice,0))
    a.send({type:'slot',seat:2,role:'computer'})
    await b.state(s=>s.lobby?.roles[2]==='computer')
    await b.reject(pick(choice,2))
    a.send(pick(choice))
    await a.reject(ready)
    a.send(pick(choice,2))
    b.send(pick(choice))
    const s=await b.state(s=>s.lobby?.chosen.every(Boolean))
    assert.deepEqual(s.lobby.choices,[null,choice,null])
    b.send(ready)
    await a.state(s=>s.lobby?.ready[1])
    await b.reject(pick(presetChoice(profile,2)))
    a.send(pick(presetChoice(profile,1),2))
    const reset=await a.state(s=>s.lobby?.choices[2]?.preset===1)
    assert.deepEqual(reset.lobby.ready,[false,false,false])
    await a.close()
    await b.close()
    await host.stop()
    checkSave(JSON.parse(await host.snapshot()))
    await host.start()
    const back=await host.connect(),other=await host.connect()
    await back.join({token:first.token})
    await other.join({token:second.token})
    const lobby=(await back.state()).lobby
    assert.deepEqual(lobby.choices,[choice,null,presetChoice(profile,1)])
    other.send({type:'observe',observe:true})
    await back.state(s=>s.lobby?.roles[1]==='observer'&&!s.lobby.chosen[1])
    await other.reject(pick(choice))
    other.send({type:'observe',observe:false})
    await other.state(s=>s.lobby?.roles[1]==='human'&&!s.lobby.chosen[1])
    other.send(pick(choice))
    await back.state(s=>s.lobby?.chosen.every(Boolean))
    back.send(ready)
    other.send(ready)
    await back.state(s=>s.lobby?.ready[0]&&s.lobby.ready[1])
    back.send(begin)
    const {game}=await back.state(s=>!s.lobby)
    assert.deepEqual(game.players[0].civilization,choice)
    assert.equal(game.players[1],null)
    await back.reject(pick(choice))
    await back.close()
    await other.close()
    await host.stop()
    const saved=JSON.parse(await host.snapshot())
    checkSave(saved)
    assert.equal(saved.game.players[2].civilization.preset,1)
    assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(saved.game))
  })
}
test('incompatible bonuses, changed starting drafts and forged refunds are rejected',()=>{
  const data=match('EE')
  const town=find(data.game,'town')
  assert.equal(command(data.game,0,{type:'train',ids:[town.id],kind:'villager'}),null)
  for(const change of [
    d=>d.game.players[0].civilization.mask=2047,
    d=>d.game.players[0].civilization.version=2,
    d=>d.replay.initial.game.players[0].civilization.mask=1,
    d=>find(d.game,'town').queue[0].paid.food++,
    d=>d.choices=[null,null],
  ]){
    const bad=structuredClone(data)
    change(bad)
    assert.throws(()=>checkSave(bad),IncompatibleSave)
  }
  const game=createGame()
  game.players[0].civilization=custom('EE',1)
  assert.throws(()=>checkSave({version:1,seats:['a','b'],game}),IncompatibleSave)
})

for(const profile of ['EE','AoC'])test(profile+' solo validates two civilizations before recording, hides the opponent and restores both',async t=>{
  const server=await setup(t),client=await server.connect()
  const settings={profile,speed:2,difficulty:'medium'}
  const human=presetChoice(profile,3),computer=presetChoice(profile,2)
  const soloChoices=profile==='EE'?[custom(profile,human.mask),custom(profile,1)]:[human,computer]
  const join={type:'join',room:'river',solo:true,settings,soloChoices}
  for(const invalid of [[human],[human,custom(profile,1)],[human,{...computer,mask:computer.mask+2**32}],
    [human,presetChoice(profile==='EE'?'AoC':'EE',1)],[custom(profile,1),custom(profile,2047)]]){
    await client.reject({...join,soloChoices:invalid})
  }
  await client.reject({...join,solo:false,settings:{profile}})
  await client.reject({...join,scenario:{}})
  const {token}=await client.join({solo:true,settings,soloChoices})
  const {game}=await client.state()
  assert.deepEqual(game.players[0].civilization,soloChoices[0])
  assert.equal(game.players[1]?.civilization,undefined)
  assert.equal(find(game,'villager').maxHp,85)
  client.send({type:'command',seq:1,cmd:{type:'train',ids:[find(game,'town').id],kind:'villager'}})
  const queued=await client.state(s=>find(s.game,'town').queue?.length&&s.game.tick>game.tick)
  const job=find(queued.game,'town').queue[0]
  assert.deepEqual(job.paid,{food:40})
  assert.equal(job.total,50)
  await client.close()
  await server.stop()
  const data=JSON.parse(await server.snapshot())
  checkSave(data)
  assert.deepEqual(data.game.players.map(p=>p.civilization),soloChoices)
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  data.game.players[1].civilization=soloChoices[0]
  assert.throws(()=>checkSave(data),IncompatibleSave)
  await server.start()
  const back=await server.connect()
  await back.join({token,solo:true,soloChoices:soloChoices.slice().reverse()})
  assert.deepEqual((await back.state()).game.players[0].civilization,soloChoices[0])
})


test('speed belongs to the civilian surcharge group and has a canonical save version',()=>{
  let accepted=0
  for(let mask=0;mask<4096;mask++){
    const version=mask>=2048?2:1,base=mask&2047
    const peers=[6,7,8,9].filter(i=>mask&(1<<i)).length
    const cost=points(base)+(version===2?4+2*peers:0)
    assert.equal(choiceVersion(mask),version)
    assert.equal(points(mask),cost)
    if(cost>0&&cost<=100)accepted++
    for(const profile of ['EE','AoC']){
      const settings={profile,civilizations:'custom'},choice={...custom(profile,mask),version}
      assert.equal(validChoice(settings,choice),cost>0&&cost<=100)
      assert.ok(!validChoice(settings,{...choice,version:3-version}))
    }
  }
  assert.equal(accepted,2578)
  assert.equal(points(1<<26),-1)
})

for(const profile of ['EE','AoC']){
  test(profile+' speed applies after endurance and persists through fishing refits, saves and replay',()=>{
    const choice={...custom(profile,2048),version:2}
    const data=match(profile,13,choice),{game}=data
    const send=cmd=>{
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    const p=game.players[0],worker=find(game,'villager')
    for(let i=0;i<=4;i++){
      assert.equal(citizenSpeed(p,i),kernel.medical_speed(i)*1.2)
      if(i)assert.equal(medicalLabel({citizenSpeed:i},'en',p),'Citizen · '+(kernel.medical_speed(i)*12).toFixed(2)+' m/s')
    }
    const distance=e=>{
      const {x,z}=e
      step(game)
      return Math.hypot(e.x-x,e.z-z)
    }
    send({type:'move',ids:[worker.id],x:-16.23891,z:8.3547})
    assert.ok(Math.abs(distance(worker)-.36*1.15*1.2)<1e-10)
    send({type:'build',ids:[worker.id],kind:'dock',x:-12.12345,z:4.23891})
    run(game,320)
    const ids=[find(game,'dock').id]
    send({type:'train',kind:'boat',ids})
    run(game,60)
    const boat=find(game,'boat')
    for(const [level,base] of [.325,.35,.375,.4,.4].entries()){
      if(level){
        send({type:'upgrade',kind:'boat',ids})
        run(game,kernel.boat_upgrade_ticks())
      }
      assert.equal(boat.level??0,level)
      send({type:'move',ids:[boat.id],x:level%2?-12:-40,z:0})
      assert.ok(Math.abs(distance(boat)-base*1.2)<1e-10)
      checkSave(structuredClone(data))
      send({type:'stop',ids:[boat.id]})
    }
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    const invalid=structuredClone(data)
    invalid.game.players[0].civilization.version=1
    assert.throws(()=>checkSave(invalid),IncompatibleSave)
    for(const flags of [{transport:true},{warRaft:true}]){
      const sample=player=>{
        const ship={x:-12,z:0,owner:0,...flags}
        sail(ship,{x:-20,z:0},0,{...game,players:[player]})
        return ship.x
      }
      assert.equal(sample(p),sample({...p,civilization:undefined}))
    }
  })
}

for(const profile of ['EE','AoC'])test(profile+' speed choice survives a restart during an active march',async t=>{
  const host=await setup(t),a=await host.connect()
  const speed={...custom(profile,2048),version:2},basic=custom(profile,1)
  const settings={profile,startEpoch:3}
  const join={type:'join',room:'river',solo:true,settings}
  await a.reject({...join,soloChoices:[{...speed,version:1},basic]})
  await a.reject({...join,soloChoices:[{...basic,version:2},basic]})
  const {token}=await a.join({solo:true,settings,soloChoices:[speed,basic]})
  const worker=find((await a.state()).game,'villager')
  a.send({type:'command',seq:1,cmd:{type:'move',ids:[worker.id],x:-40.125,z:12.25}})
  const marching=s=>find(s.game,'villager').order?.type==='move'
  await a.state(marching)
  await a.close()
  await host.stop()
  const data=JSON.parse(await host.snapshot())
  checkSave(data)
  assert.ok(marching(data))
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  await host.start()
  const back=await host.connect()
  await back.join({token,solo:true})
  const resumed=await back.state(marching)
  assert.deepEqual(resumed.game.players[0].civilization,speed)
  const next=await back.state(s=>s.game.tick>resumed.game.tick)
  const start=find(resumed.game,'villager'),end=find(next.game,'villager')
  const stride=Math.hypot(end.x-start.x,end.z-start.z)/(next.game.tick-resumed.game.tick)
  assert.ok(Math.abs(stride-.432)<1e-8,'resumed stride '+stride)
})


test('foot archer pairs each add four points and use canonical versions',()=>{
  let accepted=0
  for(let mask=0;mask<524288;mask++){
    const selected=[3,8,4,4,5,4,2].filter((_,i)=>mask&(1<<(12+i)))
    const cost=points(mask&4095)+selected.reduce((sum,n,i)=>sum+n+i*4,0)
    assert.equal(points(mask),cost)
    if(cost>0&&cost<=100)accepted++
    for(const profile of ['EE','AoC']){
      const settings={profile,civilizations:'custom'}
      for(const version of [1,2,3,4,5,6,7]){
        const canonical=mask>=131072?6:mask>=32768?5:mask>=16384?4:mask>=4096?3:mask>=2048?2:1
        assert.equal(validChoice(settings,{...custom(profile,mask),version}),version===canonical&&cost>0&&cost<=100)
      }
    }
  }
  assert.equal(accepted,154559)
})

test('mounted bonuses use a separate price group across every previous spending total',()=>{
  // Group by exact previous cost. Only the seven new bits contribute to
  // the new surcharge. Keep one representative and count all combinations.
  const totals=new Map()
  for(let mask=0;mask<1<<19;mask++){
    const cost=points(mask)
    if(!totals.has(cost))totals.set(cost,{mask,count:0})
    totals.get(cost).count++
  }
  let accepted=154559
  for(let group=1;group<128;group++){
    const prices=[3,8,4,4,5,4,2].filter((_,bit)=>group&(1<<bit))
    const extra=prices.reduce((sum,n,i)=>sum+n+i*4,0)
    for(const [cost,previous] of totals){
      const mask=previous.mask|(group<<19)
      assert.equal(points(mask),cost+extra)
      assert.equal(choiceVersion(mask),7)
      const valid=cost+extra<=100
      if(valid)accepted+=previous.count
      for(const profile of ['EE','AoC']){
        const settings={profile,civilizations:'custom'}
        const choice={...custom(profile,mask),version:7}
        assert.equal(validChoice(settings,choice),valid)
        assert.ok(!validChoice(settings,{...choice,version:6}))
      }
    }
  }
  assert.equal(accepted,6465505)
})

const rangeOrder={type:'build',ids:[3],kind:'archery',x:-16.124,z:9.125}
for(const profile of ['EE','AoC']){
  const choice={...custom(profile,12288),version:3}
  function range(epoch,draft=choice){
    const data=match(profile,epoch,draft),{game}=data
    const send=cmd=>{
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    send(rangeOrder)
    run(game,200)
    const site=find(game,'archery')
    return {data,game,site,send,p:game.players[0],issue:(type,kind)=>send({type,kind,ids:[site.id]})}
  }
  test(profile+' archer training discounts only five foot units and checks saved payment',()=>{
    for(const unit of archery){
      const {data,game,site,p,issue}=range(unit.from)
      const before={...p}
      const foot=['slinger','bowman','composite-bow','crossbow','longbow'].includes(unit.id)
      const ticks=foot?Math.round(unit.ticks*.7):unit.ticks
      issue('train',unit.id)
      const job=site.queue[0]
      assert.equal(job.total,ticks)
      for(const [key,n] of Object.entries(unit.price)){
        const price=foot?n*.8:n
        assert.equal(job.paid[key],price)
        assert.equal(p[key],before[key]-price)
      }
      checkSave(structuredClone(data))
      for(const change of [q=>q.paid.gold++,q=>q.total++,q=>q.trainedAs='soldier']){
        const bad=structuredClone(data)
        change(find(bad.game,'archery').queue[0])
        assert.throws(()=>checkSave(bad),IncompatibleSave)
      }
      issue('cancel','soldier')
      for(const key of Object.keys(unit.price))assert.equal(p[key],before[key])
      issue('train',unit.id)
      run(game,ticks)
      assert.equal(game.entities.at(-1).unit,unit.id)
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    }
  })
  test(profile+' foot archers march faster after each paid rank and replay exactly',()=>{
    for(const unit of archery){
      const draft={...choice,mask:28672,version:4}
      const {data,game,send,issue,site}=range(unit.from,draft)
      issue('train',unit.id)
      checkSave(structuredClone(data))
      run(game,site.queue[0].total)
      const soldier=game.entities.at(-1),ids=[soldier.id]
      send({type:'move',ids,x:-25.26,z:20.732})
      run(game,120)
      assert.equal(soldier.unit,unit.id)
      const foot=['slinger','bowman','composite-bow','crossbow','longbow'].includes(unit.id)
      for(let rank=0;rank<=2;rank++){
        if(rank){
          send({type:'attribute',ids,kind:'speed'})
          run(game,kernel.attribute_ticks())
        }
        const {x,z}=soldier
        send({type:'move',ids,x:-14.26,z:24.732})
        step(game)
        const distance=Math.hypot(soldier.x-x,soldier.z-z)
        const expected=.45*(1+rank*.1)*(foot?1.2:1)
        assert.ok(Math.abs(distance-expected)<1e-9,unit.id+' rank '+rank+' moved '+distance)
        send({type:'stop',ids})
      }
      checkSave(structuredClone(data))
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    }
  })
  test(profile+' bowman attacks at the improved range on command and standing ground',()=>{
    for(const [mask,attack,reach] of [[32768,11,4],[65536,9,4.8],[98304,11,4.8],[126976,11,4.8]]){
      const {game,issue,send,site,data}=range(3,{...choice,mask,version:5})
      issue('train','bowman')
      run(game,site.queue[0].total)
      const soldier=game.entities.at(-1),ids=[soldier.id]
      const enemy=find(game,'villager',1)
      for(const improved of [false,true]){
        if(improved){
          for(const kind of ['attack','range']){
            send({type:'attribute',kind,ids})
            run(game,kernel.attribute_ticks())
          }
        }
        checkSave(structuredClone(data))
        assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
        for(const stand of [true,false])for(const extra of [0,.001]){
          const duel=structuredClone(game)
          const shooter=duel.entities.find(e=>e.id===soldier.id)
          const target=duel.entities.find(e=>e.id===enemy.id)
          Object.assign(shooter,{x:-25,z:20})
          Object.assign(target,{x:-25+reach*(improved?1.15:1)+.35+extra,z:20})
          const log={game:duel,replay:recordFrom(duel,updateVision(duel))}
          const cmd=stand?{type:'behaviour',kind:'stand',ids}:{type:'attack',ids,target:target.id}
          assert.equal(command(duel,0,cmd),null)
          recordOrder(log,0,1,cmd)
          step(duel)
          assert.equal(enemy.hp-target.hp,extra?0:attack+Number(improved),JSON.stringify({mask,stand,improved,extra}))
          if(stand||!extra)assert.equal(shooter.x,-25)
          assert.equal(checksum(replay(log.replay,duel.tick)),checksum(duel))
        }
      }
    }
  })
  const defense={...choice,mask:3<<17,version:6}
  test(profile+' archer health follows training and ranks, forged health fails on load',()=>{
    for(const unit of archery){
      const {game,issue,send,site,data}=range(unit.from,defense)
      issue('train',unit.id)
      run(game,site.queue[0].total)
      const soldier=game.entities.at(-1),ids=[soldier.id]
      const foot=['slinger','bowman','composite-bow','crossbow','longbow'].includes(unit.id)
      for(let rank=0;rank<=2;rank++){
        if(rank){
          send({type:'attribute',kind:'health',ids})
          run(game,kernel.attribute_ticks())
        }
        const hp=Math.round((unit.hp+Math.round(unit.hp*15*rank/100))*(foot?1.25:1))
        assert.deepEqual([soldier.hp,soldier.maxHp],[hp,hp],unit.id)
        checkSave(structuredClone(data))
        const bad=structuredClone(data)
        bad.game.entities.find(e=>e.id===soldier.id).maxHp++
        assert.throws(()=>checkSave(bad),IncompatibleSave)
      }
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    }
  })
  test(profile+' incoming spears use the defending archer armor after ranks',()=>{
    for(const armor of [false,true]){
      const {game,issue,send,site}=range(3,{...defense,mask:armor?3<<17:1<<17})
      issue('train','bowman')
      run(game,site.queue[0].total)
      const bow=game.entities.at(-1)
      const enemy=find(game,'soldier',1)
      equip(enemy,catalogue(profile).byId.get('spearman'))
      Object.assign(bow,{x:-25,z:20})
      Object.assign(enemy,{x:-24.2,z:20})
      for(let rank=0;rank<2;rank++){
        if(rank){
          send({type:'attribute',kind:'pierce',ids:[bow.id]})
          run(game,kernel.attribute_ticks())
        }
        const duel=structuredClone(game)
        const target=duel.entities.find(e=>e.id===bow.id)
        const log={game:duel,replay:recordFrom(duel,updateVision(duel))}
        const cmd={type:'attack',ids:[enemy.id],target:bow.id}
        assert.equal(command(duel,1,cmd),null)
        recordOrder(log,1,1,cmd)
        step(duel)
        assert.equal(bow.hp-target.hp,12-rank-Number(armor))
        assert.equal(checksum(replay(log.replay,duel.tick)),checksum(duel))
      }
    }
  })
  test(profile+' wounded archer keeps its health ratio during a refit on board',()=>{
    const {game,issue,send,site,p,data}=range(2,defense)
    issue('train','slinger')
    run(game,site.queue[0].total)
    const unit=game.entities.at(-1)
    send({type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891})
    run(game,240)
    send({type:'train',kind:'transport',ids:[find(game,'dock').id]})
    run(game,100)
    const boat=find(game,'boat')
    Object.assign(unit,{x:boat.x,z:5,hp:44})
    send({type:'attribute',ids:[unit.id],kind:'health'})
    send({type:'board',ids:[unit.id],target:boat.id})
    run(game,kernel.attribute_ticks())
    const passenger=boat.passengers[0]
    assert.deepEqual([passenger.hp,passenger.maxHp],[51,101])
    p.epoch=3
    issue('upgrade','bowman')
    run(game,100)
    assert.deepEqual([passenger.unit,passenger.hp,passenger.maxHp],['bowman',69,136])
    checkSave(structuredClone(data))
    const bad=structuredClone(data)
    find(bad.game,'boat').passengers[0].maxHp=109
    assert.throws(()=>checkSave(bad),IncompatibleSave)
  })
  test(profile+' conversion changes archer health to the new owner and preserves injury',()=>{
    const {game,issue,send,site}=range(3,defense)
    issue('train','bowman')
    run(game,site.queue[0].total)
    const unit=game.entities.at(-1)
    send({type:'build',ids:[3],kind:'temple',x:-10.125,z:8.25})
    run(game,300)
    send({type:'train',kind:'priest',ids:[find(game,'temple').id]})
    run(game,90)
    const priest=find(game,'priest')
    Object.assign(unit,{owner:1,x:-24,z:20,hp:38,maxHp:95})
    Object.assign(priest,{x:-25,z:20})
    const log={game,replay:recordFrom(game,updateVision(game))}
    const cmd={type:'convert',target:unit.id,ids:[priest.id]}
    assert.equal(command(game,0,cmd),null)
    recordOrder(log,0,1,cmd)
    run(game,kernel.faith_delay(false))
    assert.deepEqual([unit.owner,unit.hp,unit.maxHp],[0,48,119])
    assert.equal(checksum(replay(log.replay,game.tick)),checksum(game))
  })
  test(profile+' upgrade preserves the queued slinger payment',()=>{
    const {data,game,site,p,issue}=range(2)
    p.epoch=3
    issue('upgrade','bowman')
    assert.deepEqual(site.queue[0].paid,{wood:25,gold:25})
    issue('train','slinger')
    run(game,100)
    const job=site.queue[0]
    assert.equal(job.trainedAs,'slinger')
    assert.equal(job.unit,'bowman')
    assert.equal(job.total,53)
    checkSave(structuredClone(data))
    const {wood,gold}=p
    issue('cancel','soldier')
    assert.deepEqual([p.wood-wood,p.gold-gold],[24,24])
  })
}

test('mixed mounted and foot discounts survive server restart during training',async t=>{
  const host=await setup(t),a=await host.connect()
  const profile='AoC',choice={...custom(profile,12288|(3<<17)|(3<<19)),version:7}
  const settings={profile,startEpoch:3,stock:'deathmatch',speed:2}
  const {token}=await a.join({solo:true,settings,soloChoices:[choice,custom(profile,1)]})
  await a.state()
  a.send({type:'command',seq:1,cmd:rangeOrder})
  const site=s=>find(s.game,'archery')
  let state=await a.state(s=>site(s))
  while(site(state).buildLeft&&state.game.tick<200)state=await a.state(s=>s.game.tick>state.game.tick)
  assert.equal(site(state).buildLeft,0)
  a.send({type:'command',seq:2,cmd:{type:'train',kind:'bowman',ids:[site(state).id]}})
  const queued=s=>site(s)?.queue?.[0]
  await a.state(queued)
  await a.close()
  await host.stop()
  const data=JSON.parse(await host.snapshot())
  checkSave(data)
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  await host.start()
  const back=await host.connect()
  await back.join({solo:true,token})
  const resumed=await back.state(queued)
  assert.deepEqual(resumed.game.players[0].civilization,choice)
  const job=queued(resumed)
  assert.equal(job.total,53)
  assert.deepEqual(job.paid,{wood:32,gold:24})
})

test('two-word choices have one canonical representation and no overflow aliases',()=>{
  const profile='EE',settings={profile,civilizations:'custom'},old=custom(profile,1)
  const wide=mask=>({...old,version:8,mask})
  const sign=2**31
  assert.deepEqual(toggleBonus(0,32),[0,1])
  assert.deepEqual(toggleBonus([0,1],31),[sign,1])
  assert.deepEqual(toggleBonus([sign,1],32),[sign,0])
  assert.equal(toggleBonus([sign+1,0],31),1)
  assert.equal(hasBonus([0,1],0),false)
  assert.equal(hasBonus([0,1],32),true)
  assert.equal(points([sign,1]),13)
  assert.equal(points([1,1]),14)
  assert.equal(points([0,1]),3)
  assert.equal(soloMode(profile,[wide([0,1]),old]),'custom')
  assert.equal(soloMode(profile,[old,wide([sign,1])]),'custom')
  for(const mask of [0,1,2**26,sign,2**32,[],[1],[1,0],[0,0],[0,1,1],[0,2],
    [-1,1],[sign,-1],[1.5,1],[0,.5],[null,1],['0',1],[0,true],[2**32,1],
    [0,2**32+1],[0xffffffff,1],{0:0,1:1},null]){
    assert.equal(validChoice(settings,wide(mask)),false)
    assert.equal(soloMode(profile,[old,wide(mask)]),null)
  }
  for(const mask of [[0,1],[sign,0],[2**26,0],[sign,1]]){
    assert.ok(validChoice(settings,wide(mask)))
    for(let version=1;version<=7;version++)assert.ok(!validChoice(settings,{...wide(mask),version}))
  }
  for(let subset=1;subset<128;subset++){
    const prices=[4,9,5,5,6,5,3].filter((_,bit)=>subset&(1<<bit))
    const extra=prices.reduce((sum,n,i)=>sum+n+i*5,0)
    for(const legacy of [0,1,2048,1<<25,(3<<19)|12288]){
      const mask=[legacy+(subset%64)*2**26,subset>>6]
      assert.equal(points(mask),points(legacy)+extra)
      assert.equal(validChoice(settings,wide(mask)),points(legacy)+extra<=100)
    }
  }
})

for(const profile of ['EE','AoC'])test(profile+' mixed v7/v8 lobby preserves both words, starting troops and ready votes',async t=>{
  const host=await setup(t),a=await host.connect(),b=await host.connect()
  const settings={profile,startEpoch:7,civilizations:'custom'}
  const {token}=await a.join({lobby:true,settings})
  const second=await b.join()
  const wide={...custom(profile,[2**31+2048,1]),version:8}
  const legacy={...custom(profile,1<<25),version:7}
  await a.reject(pick({...wide,mask:[0,2]}))
  await a.reject(pick({...wide,mask:[0,1,1]}))
  await a.reject(pick({...wide,mask:[1,0]}))
  await a.reject(pick({...wide,mask:[0xfc000000,1]}))
  a.send(pick(wide))
  b.send(pick(legacy))
  const lobby=await b.state(s=>s.lobby?.chosen.every(Boolean))
  assert.deepEqual(lobby.lobby.choices,[null,legacy])
  b.send(ready)
  await a.state(s=>s.lobby?.ready[1])
  a.send(pick(structuredClone(wide)))
  a.send(ready)
  const agreed=await a.state(s=>s.lobby?.ready[0])
  assert.ok(agreed.lobby.ready[1])
  a.send(begin)
  const {game}=await a.state(s=>!s.lobby)
  assert.equal(find(game,'soldier').maxHp,338)
  assert.deepEqual(game.players[0].civilization,wide)
  assert.equal(game.players[1],null)
  await a.close()
  await b.close()
  await host.stop()
  const saved=JSON.parse(await host.snapshot())
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(saved.game))
  const bad=structuredClone(saved)
  bad.game.players[0].civilization.mask[1]=0
  assert.throws(()=>checkSave(bad),IncompatibleSave)
  await host.start()
  const back=await host.connect(),other=await host.connect()
  await back.join({token})
  await other.join({token:second.token})
  assert.deepEqual((await back.state()).game.players[0].civilization,wide)
  assert.deepEqual((await other.state()).game.players[1].civilization,legacy)
})

for(const range of [false,true])for(const fishing of [false,true])test('independent groups combine under the same 100 point budget, fishing = '+fishing+', citizen range = '+range,()=>{
  let counts=[1n]
  for(const [start,width,total] of [[0,12,2578],[12,7,154559],[19,7,6465505],[26,7,153976171],[33,6,3288180366],[39,6,61560618618],[45,7,2462483899053],[52,7,36096086171044],[59,5,406030507550580],[64,5,4678159768064481],[70,2,9455070254553060n],[72,6,92341131451484924n],[78,4,450944358692082595n],[82,5,1835027938970226477n],[88,6,15588461061057817974n],[94,6,123307366677243826971n]]){
    const next=[]
    for(let selection=0;selection<2**width;selection++){
      let mask=start===0&&(fishing||range)?[0,0,(fishing?32:0)+(range?2**23:0)]:0
      for(let i=0;i<width;i++)if(selection&(1<<i))mask=toggleBonus(mask,start+i)
      const cost=points(mask)
      assert.ok(cost>=0)
      counts.forEach((count,prior)=>{
        const sum=prior+cost
        if(sum<=100)next[sum]=(next[sum]??0n)+count
      })
    }
    counts=next
    if(!fishing&&!range)assert.equal(counts.reduce((sum,n)=>sum+n,0n)-1n,BigInt(total))
  }
  if(range)assert.equal(counts.reduce((sum,n)=>sum+n,0n),fishing?7055152920718172720n:60622429419492221694n)
  else if(fishing)assert.equal(counts.reduce((sum,n)=>sum+n,0n),14865942205965764579n)
})

test('melee choices keep independent group prices and fall back to earlier encodings',()=>{
  let mask=toggleBonus(0,32)
  for(const id of [33,39,44])mask=toggleBonus(mask,id)
  assert.deepEqual(mask,[0,1+2+128+4096])
  assert.equal(points(mask),3+2+2+2+3)
  assert.equal(choiceVersion(mask),9)
  for(const profile of ['EE','AoC']){
    const settings={profile,civilizations:'custom'},choice={...custom(profile,mask),version:9}
    assert.ok(validChoice(settings,choice))
    for(const bad of [{version:8},{mask:[0,1]},{mask:[0,8192]},{mask:[0,8190]},{mask:[0,2**32+2]}])
      assert.ok(!validChoice(settings,{...choice,...bad}))
  }
  for(const id of [33,39,44])mask=toggleBonus(mask,id)
  assert.equal(choiceVersion(mask),8)
  assert.equal(toggleBonus(mask,32),0)
})

for(const profile of ['EE','AoC'])test(profile+' mixed melee and legacy solo resumes with correct starting health',async t=>{
  const host=await setup(t),a=await host.connect()
  const draft={...custom(profile,[0,2**5+2**11]),version:9}
  const settings={profile,startEpoch:2,stock:'deathmatch'}
  await a.reject({type:'join',room:'river',solo:true,settings,soloChoices:[{...draft,version:8},custom(profile,1)]})
  const {token}=await a.join({solo:true,settings,soloChoices:[draft,custom(profile,1)]})
  const before=await a.state()
  assert.equal(find(before.game,'soldier').maxHp,102)
  await a.close()
  await host.stop()
  const data=JSON.parse(await host.snapshot())
  checkSave(data)
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  await host.start()
  const back=await host.connect()
  await back.join({token,solo:true})
  const resumed=await back.state()
  assert.equal(find(resumed.game,'soldier').maxHp,102)
  assert.deepEqual(resumed.game.players[0].civilization,draft)
  await back.close()
})

for(const profile of ['EE','AoC'])test(profile+' workshop choices validate both words across a server restart',async t=>{
  const host=await setup(t),a=await host.connect()
  const draft={...custom(profile,[1,2**13+2**26]),version:10}
  const settings={profile,startEpoch:4,stock:'deathmatch'}
  for(const bad of [{version:9},{mask:[0,2**27]},{mask:[0,127*2**20]},{mask:[0,2]}])
    await a.reject({type:'join',room:'river',solo:true,settings,soloChoices:[{...draft,...bad},custom(profile,1)]})
  const {token}=await a.join({solo:true,settings,soloChoices:[draft,custom(profile,1)]})
  await a.state()
  await a.close()
  await host.stop()
  const data=JSON.parse(await host.snapshot())
  checkSave(data)
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  await host.start()
  const back=await host.connect()
  await back.join({token,solo:true})
  assert.deepEqual((await back.state()).game.players[0].civilization,draft)
  await back.close()
})

for(const profile of ['EE','AoC'])test(profile+' third word changes invalidate ready votes and persist across restart',async t=>{
  const host=await setup(t),a=await host.connect(),b=await host.connect()
  const settings={profile,startEpoch:4,civilizations:'custom'}
  const {token}=await a.join({lobby:true,settings})
  await b.join()
  const draft={...custom(profile,[1,2**31,1]),version:11}
  const changed={...draft,mask:[1,2**31,17]}
  for(const mask of [[0,0,0],[0,2**31],[0,0,32],[1,1,1,1],[0,2**32,1],[0,0,-1],[1,0,0.5],[1,0,null],[0,31*2**27,32],[0,127*2**20,1]])
    await a.reject(pick({...draft,mask}))
  a.send(pick(draft))
  b.send(pick(custom(profile,1)))
  await b.state(s=>s.lobby?.chosen.every(Boolean))
  b.send(ready)
  await a.state(s=>s.lobby?.ready[1])
  a.send(pick(changed))
  await a.state(s=>s.lobby?.choices[0]?.mask[2]===17&&!s.lobby.ready[1])
  b.send(ready)
  await a.state(s=>s.lobby?.ready[1])
  a.send(ready)
  await a.state(s=>s.lobby?.ready.every(Boolean))
  a.send(begin)
  const {game}=await a.state(s=>!s.lobby)
  assert.deepEqual(game.players[0].civilization,changed)
  await a.close()
  await b.close()
  await host.stop()
  const saved=JSON.parse(await host.snapshot())
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(saved.game))
  await host.start()
  const back=await host.connect()
  await back.join({token})
  assert.deepEqual((await back.state()).game.players[0].civilization,changed)
})

for(const profile of ['EE','AoC'])test(profile+' fishing uses v12 and shares only economy surcharges',()=>{
  const settings={profile,civilizations:'custom'}
  for(let low=0;low<4096;low++){
    const mask=toggleBonus(low,69)
    const peers=[0,1,2,3,4,5].filter(id=>low&(1<<id)).length
    const price=points(low)+9+6*peers
    assert.deepEqual(mask,[low,0,32])
    assert.equal(choiceVersion(mask),12)
    assert.equal(points(mask),price)
    assert.equal(validChoice(settings,{...custom(profile,mask),version:12}),price<=100)
    assert.equal(toggleBonus(mask,69),low)
  }
  for(const mask of [[0,0,31],[0,0,64],[0,0,2**32+32],[1,0,32,0],[0,0,32.5]])
    assert.ok(!validChoice(settings,{...custom(profile,mask),version:12}))
})

for(const profile of ['EE','AoC'])test(profile+' general bonuses never add a pair surcharge, even alongside population',()=>{
  const settings={profile,civilizations:'custom'}
  for(const [third,cost] of [[64,10],[128,4],[192,14]]){
    const mask=[1024,0,third]
    assert.equal(choiceVersion(mask),13)
    assert.equal(points(mask),9+cost)
    assert.ok(validChoice(settings,{...custom(profile,mask),version:13}))
    assert.ok(!validChoice(settings,{...custom(profile,mask),version:12}))
  }
  for(const third of [32,63,256,2**32+128,-1,64.5])
    assert.ok(!validChoice(settings,{...custom(profile,[0,0,third]),version:13}))
})

for(const profile of ['EE','AoC'])test(profile+' frigate price includes only pairs from the same fleet',()=>{
  const settings={profile,civilizations:'custom'}
  for(let subset=1;subset<64;subset++){
    const prices=[2,7,3,3,4,3].filter((_,i)=>subset&(1<<i))
    const total=prices.reduce((sum,n,i)=>sum+n+i*3,0)
    const mask=[1,0,subset*256+32]
    assert.equal(choiceVersion(mask),14)
    assert.equal(points(mask),total+26)
    assert.ok(validChoice(settings,{...custom(profile,mask),version:14}))
    assert.ok(!validChoice(settings,{...custom(profile,mask),version:13}))
  }
  for(const third of [255,16384,2**32+256,-1,256.5])
    assert.ok(!validChoice(settings,{...custom(profile,[0,0,third]),version:14}))
})

for(const profile of ['EE','AoC'])test(profile+' transports and frigates together spend exactly the full budget',async t=>{
  const settings={profile,civilizations:'custom'}
  const fleet=[0,0,63*256+15*2**14]
  assert.equal(points(fleet),100)
  assert.equal(choiceVersion(fleet),15)
  const choice={...custom(profile,fleet),version:15}
  assert.ok(validChoice(settings,choice))
  assert.ok(!validChoice(settings,{...choice,version:14}))
  for(const mask of [[0,0,2**18],[1,0,fleet[2]],[0,0,2**32+2**14]])
    assert.ok(!validChoice(settings,{...choice,mask}))
  const host=await setup(t),a=await host.connect()
  const {token}=await a.join({solo:true,settings:{profile,startEpoch:3},soloChoices:[choice,custom(profile,1)]})
  await a.state()
  await a.close()
  await host.stop()
  const data=JSON.parse(await host.snapshot())
  checkSave(data)
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  await host.start()
  const back=await host.connect()
  await back.join({token,solo:true})
  assert.deepEqual((await back.state()).game.players[0].civilization,choice)
  await back.close()
})

test('tower choices require version 16 and reject unknown building bits',()=>{
  const settings={profile:'EE',civilizations:'custom'}
  const choice={...custom('EE',[0,0,3*2**18]),version:16}
  assert.equal(points(choice.mask),10)
  assert.ok(validChoice(settings,choice))
  assert.ok(!validChoice(settings,{...choice,version:15}))
  assert.ok(!validChoice(settings,{...choice,mask:[0,0,2**20]}))
})

test('v20 requires the shortest exact mask and a fourth-word change invalidates ready votes',()=>{
  const profile='EE',settings={profile,civilizations:'custom'}
  const choice=mask=>({version:20,mask,profile,preset:0})
  const base=[0,0,2**31],extended=toggleBonus(base,99)
  assert.deepEqual(extended,[0,0,2**31,8])
  assert.deepEqual(toggleBonus(extended,99),base)
  assert.equal(choiceVersion(toggleBonus(base,95)),1)
  for(const mask of [base,extended,[0,0,0,1]]){
    assert.ok(validChoice(settings,choice(mask)))
    assert.ok(!validChoice(settings,{...choice(mask),version:19}))
  }
  for(const mask of [[...base,0],[...base,16],[...base,-1],[...base,1.5],[...extended,1],[0,0,2**32,1]]){
    assert.ok(!validChoice(settings,choice(mask)))
    assert.equal(points(mask),-1)
  }
  const room={data:{game:createGame(2,settings),seats:['a','b'],lobby:[0,1],roles:['human','human'],
    choices:[choice(base),null]},ready:[false,true]}
  const submit=mask=>configure(room,0,{type:'civilization',choice:choice(mask)},()=>true)
  assert.equal(submit(base),undefined)
  assert.equal(room.ready[1],true)
  for(const mask of [extended,[...base,2],base]){
    room.ready[1]=true
    assert.equal(submit(mask),undefined)
    assert.deepEqual(room.ready,[false,false])
    assert.deepEqual(room.data.choices[0].mask,mask)
  }
})

for(const profile of ['EE','AoC'])test(profile+' mixed v19/v20 lobby preserves spear armor after restart',async t=>{
  const host=await setup(t),a=await host.connect(),b=await host.connect()
  const {token}=await a.join({lobby:true,settings:{profile,startEpoch:4,civilizations:'custom'}})
  await b.join()
  const legacy={...custom(profile,[0,0,2**23]),version:19}
  const shorter={...custom(profile,[0,0,2**31]),version:20}
  const armored={...shorter,mask:[...shorter.mask,8]}
  await a.reject(pick({...armored,version:19}))
  await a.reject(pick({...armored,mask:[...shorter.mask,16]}))
  a.send(pick(shorter))
  b.send(pick(legacy))
  await b.state(s=>s.lobby?.chosen.every(Boolean))
  b.send(ready)
  await a.state(s=>s.lobby?.ready[1])
  a.send(pick(armored))
  const changed=await a.state(s=>s.lobby?.choices[0]?.mask.length===4)
  assert.deepEqual(changed.lobby.ready,[false,false])
  b.send(ready)
  a.send(ready)
  await a.state(s=>s.lobby?.ready.every(Boolean))
  a.send(begin)
  assert.deepEqual((await a.state(s=>!s.lobby)).game.players[0].civilization,armored)
  await a.close()
  await b.close()
  await host.stop()
  const saved=JSON.parse(await host.snapshot())
  checkSave(saved)
  assert.deepEqual(saved.game.players.map(p=>p.civilization),[armored,legacy])
  assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(saved.game))
  await host.start()
  const back=await host.connect()
  await back.join({token})
  assert.deepEqual((await back.state()).game.players[0].civilization,armored)
})

test('Castile uses exactly its approved three-word AoC preset',()=>{
  const choice=presetChoice('AoC',24),settings={profile:'AoC',civilizations:'preset'}
  assert.equal(points(choice.mask),100)
  assert.equal(soloMode('AoC',[choice,presetChoice('AoC',22)]),'preset')
  assert.equal(validChoice({...settings,profile:'EE'},{...choice,profile:'EE'}),false)
  for(let bit=0;bit<96;bit++){
    const mask=choice.mask.slice(),i=bit>>5
    mask[i]=(mask[i]^(1<<(bit%32)))>>>0
    assert.equal(validChoice(settings,{...choice,mask}),false)
  }
})
