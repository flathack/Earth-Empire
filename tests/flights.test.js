import {kernel} from '../web/kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,step} from '../src/sim.js'
import {aircraft,flightView,validFlights,stepFlights} from '../src/flights.js'
import {playerView,updateVision} from '../src/visibility.js'
import {recordFrom,recordOrder,checkpoint,replay,checksum} from '../src/replay.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {population} from '../web/population.js'
import {flightMessages} from '../web/flight-hud.js'
import {buildingHealth} from '../web/building-stats.js'
import {buildTicks} from '../web/construction.js'

function field(game,owner,x,z){
  const player=game.players[owner],id=game.nextId++
  const hp=buildingHealth('airfield',player)
  game.entities.push({type:'airfield',id,owner,x,z,hp,maxHp:hp,queue:[],
    buildTotal:buildTicks('airfield',player),buildLeft:0})
  return id
}
const train=base=>({type:'train',kind:'fighter',ids:[base]})
const upgrade=base=>({...train(base),type:'upgrade'})
const dispatch=(base,x,z,plane=0)=>({type:'dispatch',ids:[base],plane,x,z})
const recall=(base,plane=0)=>({type:'recall',ids:[base],plane})
function advance(game,n){
  for(let i=0;i<n;i++)step(game)
}
function denied(game,owner,cmd,reason){
  const before=checksum(game),result=command(game,owner,cmd)
  if(reason)assert.equal(result,reason)
  else assert.ok(result)
  assert.equal(checksum(game),before)
}

for(const profile of ['EE','AoC']){
  test(profile+' cancels the exact flight job across save and replay without duplicate credit',()=>{
    const game=createGame(2,{profile,startEpoch:11})
    const base=field(game,0,-20.54213,8.95762),other=field(game,0,-35,15)
    const fog=updateVision(game),data={game,fog,seats:['a','b'],version:1,replay:recordFrom(game,fog)}
    const stock=()=>[game.players[0].gold,game.players[0].iron,population(game,0).reserved]
    const before=stock()
    const issue=cmd=>{
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    const tick=()=>{step(game);data.fog=updateVision(game,data.fog);checkpoint(data)}
    for(const upgrading of [false,true]){
      const buy=upgrading?upgrade(base):train(base)
      issue(buy)
      const cancel={type:'cancelFlight',ids:[base],version:1,upgrade:upgrading,finish:game.tick+(upgrading?120:100)}
      tick()
      const restored=structuredClone(data)
      checkSave(restored)
      denied(game,1,cancel)
      for(const change of [{version:2},{upgrade:!upgrading},{ids:[other]},{finish:cancel.finish+1},{refund:999}]){
        denied(game,0,{...cancel,...change})
      }
      issue(cancel)
      assert.equal(command(restored.game,0,cancel),null)
      assert.equal(checksum(restored.game),checksum(game))
      assert.deepEqual(stock(),before)
      denied(game,0,cancel)
      issue(buy)
      denied(game,0,cancel)
      issue({...cancel,finish:cancel.finish+1})
      assert.deepEqual(stock(),before)
      tick()
    }
    checkSave(data)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    const forged=structuredClone(data)
    forged.replay.orders[1].cmd.version=2
    assert.throws(()=>checkSave(forged),IncompatibleSave)
  })
  test(profile+' training, two consecutive XI upgrades, cross-water flight, save and replay',()=>{
    const game=createGame(2,{profile,startEpoch:11})
    const base=field(game,0,-20.54213,8.95762),other=field(game,0,-35,15)
    const fog=updateVision(game),data={game,fog,seats:['a','b'],version:1,replay:recordFrom(game,fog)}
    function order(cmd){
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    function run(ticks){
      for(let i=0;i<ticks;i++){
        step(game)
        data.fog=updateVision(game,data.fog)
        checkpoint(data)
      }
    }
    const before=population(game,0)
    const own=()=>playerView(game,0,data.fog[0])
    assert.equal(own().flight.level,0)
    denied(game,1,train(base))
    order(train(base))
    assert.equal(population(game,0).reserved,before.reserved+1)
    assert.equal(population(own(),0).reserved,before.reserved+1)
    assert.deepEqual(own().flight.jobs,[{base,remaining:100,upgrade:false}])
    denied(game,0,train(base),'queue')
    run(100)
    assert.equal(population(game,0).active,before.active+1)
    assert.equal(population(own(),0).reserved,before.reserved)
    order(upgrade(base))
    denied(game,0,upgrade(other),'queued')
    run(120)
    order(upgrade(base))
    run(120)
    assert.equal(own().flight.level,2)
    assert.equal(own().flight.planes[0].hp,550)
    assert.deepEqual([game.players[0].gold,game.players[0].iron],[280,430])
    denied(game,0,upgrade(base),'epoch')
    denied(game,0,dispatch(other,5,5),'target')
    denied(game,0,dispatch(base,51,0),'position')
    denied(game,0,dispatch(base,NaN,0),'position')
    denied(game,0,dispatch(base,6,0,-1),'target')
    order(dispatch(base,-19,0))
    assert.deepEqual(aircraft(game),[])
    run(24)
    assert.equal(own().flight.planes[0].phase,'Patrol')
    assert.deepEqual(own().aircraft.map(p=>[p.x,p.z]),[[-19,0]])
    const opponent=playerView(game,1,data.fog[1])
    assert.equal(opponent.wings,undefined)
    assert.deepEqual(opponent.flight.planes,[])
    assert.deepEqual(opponent.aircraft,[])
    const {payload,format}=encodeMatch(data)
    const restored=JSON.parse(JSON.stringify({...payload,format}))
    checkSave(restored)
    order(recall(base))
    assert.equal(command(restored.game,0,recall(base)),null)
    run(40)
    advance(restored.game,40)
    assert.equal(checksum(restored.game),checksum(game))
    assert.equal(own().flight.planes[0].phase,'Hangar')
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })
}

test('aircraft with equal local IDs fire simultaneously, respect teams and hide both tracer endpoints',()=>{
  const game=createGame(3,{profile:'EE',startEpoch:10})
  const bases=[field(game,0,-5,25),field(game,1,5,25)]
  for(const [owner,id] of bases.entries())assert.equal(command(game,owner,train(id)),null)
  advance(game,100)
  for(const [owner,id] of bases.entries())assert.equal(command(game,owner,dispatch(id,0,25)),null)
  game.teams=[0,0,2]
  advance(game,7)
  assert.deepEqual(aircraft(game).map(p=>p.hp),[425,425])
  game.teams=[0,1,2]
  step(game)
  const publicView=flightView(game,0,false,p=>p.x<0)
  assert.equal(publicView.aircraft.length,1)
  assert.equal(publicView.aircraft[0].shot,undefined)
  const all=flightView(game,0,true,()=>false)
  assert.equal(all.flight,undefined)
  assert.equal(all.aircraft.length,2)
  assert.equal(all.aircraft[0].hp,all.aircraft[1].hp)
  assert.ok(all.aircraft[0].hp<425)
  for(const [i,p] of all.aircraft.entries()){
    assert.equal(p.id,0)
    assert.equal(p.shot.x,all.aircraft[1-i].x)
    assert.equal(p.shot.z,25)
  }
  advance(game,24)
  assert.deepEqual(aircraft(game),[])
  assert.equal(validFlights(game),true)
})

test('loss of a runway diverts airborne fighters and retires its training slot',()=>{
  const game=createGame(2,{profile:'AoC',startEpoch:10})
  const base=field(game,0,-15,25),alternate=field(game,0,-25,25)
  assert.equal(command(game,0,train(base)),null)
  advance(game,100)
  assert.equal(command(game,0,dispatch(base,-13,25)),null)
  advance(game,6)
  assert.equal(command(game,0,train(base)),null)
  game.entities.find(e=>e.id===base).hp=0
  step(game)
  const panel=()=>flightView(game,0,false,()=>false).flight
  assert.equal(panel().planes[0].home,alternate)
  assert.equal(panel().planes[0].phase,'Return')
  assert.deepEqual(panel().jobs,[])
  advance(game,30)
  assert.equal(panel().planes[0].phase,'Hangar')
  const replacement=field(game,0,-15,25)
  assert.equal(command(game,0,train(replacement)),null)
  assert.deepEqual(game.wings[0].ids,[alternate,replacement])
  assert.equal(validFlights(game),true)
})

test('rejected commands do not initialize wings or charge resources, saves reject forged wing state',()=>{
  const game=createGame(2,{profile:'EE',startEpoch:10})
  const base=field(game,0,-20,25)
  game.aviation=1
  denied(game,0,train(base),'invalid')
  assert.deepEqual(flightView(game,0,false,()=>true),{})
  game.aviation=2
  game.players[0].iron=99.5
  denied(game,0,train(base),'resources')
  assert.equal(game.wings,undefined)
  game.players[0].iron=200.5
  assert.equal(command(game,0,train(base)),null)
  assert.equal(game.players[0].iron,100.5)
  advance(game,100)
  assert.equal(command(game,0,dispatch(base,-18,25)),null)
  advance(game,2)
  const save={version:1,game,seats:['a','b']}
  checkSave(save)
  for(const mutate of [
    g=>g.aviation=1,g=>g.wings.push(null),g=>g.wings.reverse(),
    g=>g.wings[0].ids[0]=1,g=>g.wings[0].wing.bases[0].position[0]++,
    g=>g.wings[0].wing.planes[0].hp++,g=>g.wings[0].wing.planes[0].home=10,
    g=>g.wings[0].wing.planes[0].position[1]=100,g=>g.wings[0].wing.timing.repair++,
    g=>g.wings[0].shots.push({plane:0,x:72,z:3}),g=>g.wings[0].facing[0]=NaN,
  ]){
    const bad=structuredClone(save)
    mutate(bad.game)
    assert.throws(()=>checkSave(bad),IncompatibleSave)
  }
})

test('hangar capacity includes active pilots and new orders respect the world population limit',()=>{
  const game=createGame(2,{profile:'EE',startEpoch:10,stock:'deathmatch',worldLimit:100})
  const base=field(game,0,-12,32),second=field(game,0,-29,32)
  for(let n=0;n<15;n++){
    assert.equal(command(game,0,train(base)),null)
    advance(game,100)
  }
  assert.equal(command(game,0,dispatch(base,-13,28,14)),null)
  step(game)
  denied(game,0,train(base),'queue')
  const citizen=game.entities.find(e=>e.type==='villager'&&e.owner===0)
  const free=population(game,0).free
  for(let i=0;i<free;i++)game.entities.push({...citizen,id:game.nextId++})
  denied(game,0,train(second),'population')
  assert.equal(command(game,0,{type:'resign'}),null)
  step(game)
  assert.deepEqual(aircraft(game),[])
  assert.equal(validFlights(game),true)
})

// Measure the actual request and reply at the same ABI as web/wing.js.
function stepBytes(wing,contacts){
  const bytes=new TextEncoder().encode(JSON.stringify([wing,wing.expansion,{type:'step',contacts}]))
  const ptr=kernel.aviation_input(bytes.length)
  assert.ok(ptr)
  new Uint8Array(kernel.memory.buffer,ptr,bytes.length).set(bytes)
  const reply=kernel.aviation_match()
  assert.ok(reply)
  return [bytes.length,reply]
}

test('eight wings replace 4096 lost aircraft and airfields, reload and ignore retired IDs',()=>{
  const game=createGame(8,{profile:'AoC',startEpoch:10,stock:'deathmatch'})
  const seats=game.players.map((_,i)=>'seat'+i)
  const run=n=>{
    while(n-->0){
      game.tick++
      stepFlights(game,()=>true)
    }
  }
  const waves=[]
  for(let id=0;id<=512;id++){
    const bases=game.players.map((player,i)=>{
      // Supply replacement stock and a completed runway without simulating the economy.
      player.gold=player.iron=1000
      const base=field(game,i,-36.125+10*i,26.375)
      assert.equal(command(game,i,train(base)),null)
      return base
    })
    run(100)
    for(const state of game.wings){
      assert.deepEqual(state.wing.planes.map(p=>p.id),[id])
      assert.equal(state.ids.length,1)
    }
    if([0,255,511].includes(id)){
      const sample=game.wings.map(s=>stepBytes(s.wing,[]))
      waves.push(sample.reduce(([a,b],[x,y])=>[a+x,b+y],[0,0]))
    }
    if(id===512)break
    game.entities=game.entities.filter(e=>!bases.includes(e.id))
    run(1)
    assert.ok(game.wings.every(s=>!s.ids.length&&!s.wing.planes.length&&!s.facing.length))
  }
  console.log('Eight wings, bytes in/out at waves 1, 256, 512',waves)
  assert.ok(waves.every(pair=>pair.every(n=>n<8192)))
  const data={version:1,game,seats,fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  const restored=saved.game
  for(const [i,state] of restored.wings.entries()){
    const [base]=state.ids
    denied(restored,i,dispatch(base,0,25,0),'target')
    denied(restored,i,recall(base,511),'target')
    const cmd=dispatch(base,0,25,512)
    assert.equal(command(restored,i,cmd),null)
    recordOrder(saved,i,1,cmd)
  }
  advance(restored,3)
  assert.deepEqual(aircraft(restored).map(p=>p.id),Array(8).fill(512))
  assert.equal(checksum(replay(saved.replay,restored.tick)),checksum(restored))
  const again=encodeMatch(saved)
  checkSave({...again.payload,format:again.format})
})

test('eight compact wings exchange 1400 hostile contacts apiece without reusing IDs',()=>{
  const game=createGame(8,{profile:'EE',startEpoch:10,worldLimit:1600})
  const bases=game.players.map((_,i)=>field(game,i,-35+i*10,26))
  for(const [owner,id] of bases.entries())assert.equal(command(game,owner,train(id)),null)
  advance(game,100)
  // Synthetic battle formation. Start after a gap in both the world and
  // fighter IDs, so simultaneous hits and tracers cannot use vector slots.
  for(const [owner,state] of game.wings.entries()){
    const {wing,ids}=state
    for(let i=1;i<14;i++){
      const position=[-35+10*owner,26-i*2.5]
      ids.push(field(game,owner,...position))
      wing.bases.push({alive:true,position,job:null})
    }
    const position=[owner/10,0]
    wing.planes=Array.from({length:200},(_,i)=>({...wing.planes[0],id:5000+i,
      position,home:Math.floor(i/15),phase:{Patrol:position},destination:position}))
    wing.next_id=5200
    state.facing=Array(200).fill(0)
  }
  assert.ok(validFlights(game))
  const rows=aircraft(game)
  const sizes=game.wings.map(({wing},i)=>stepBytes(wing,rows.flatMap(({owner,x,z},id)=>
    owner===i?[]:[{id,position:[x,z],family:5,armor:0}])))
  console.log('1600 aircraft, peak bytes in/out per wing',Math.max(...sizes.map(s=>s[0])),Math.max(...sizes.map(s=>s[1])))
  assert.ok(sizes.every(([input,output])=>input<524288&&output<524288))
  stepFlights(game,()=>true)
  game.tick++
  assert.ok(validFlights(game))
  const view=flightView(game,0,true,()=>false)
  assert.ok(view.aircraft.length<1600)
  assert.ok(view.aircraft.every(p=>p.id>=5000&&p.shot))
  const survivor=view.aircraft.find(p=>p.owner===0)
  assert.equal(survivor.id,5001)
  denied(game,0,recall(bases[0],5000),'target')
  assert.equal(command(game,0,recall(bases[0],5001)),null)
  assert.equal(game.wings[0].wing.planes[0].phase,'Return')
})

test('retired plane slots cannot exhaust WASM input during the next combat tick',()=>{
  const game=createGame(2,{profile:'AoC',startEpoch:10})
  game.aviation=2 // Legacy snapshots keep retired slots and their reservation.
  const base=field(game,0,-12,32)
  assert.equal(command(game,0,train(base)),null)
  advance(game,100)
  const state=game.wings[0]
  const lost={...state.wing.planes[0],phase:'Lost',hp:0,home:null}
  const retire=()=>{
    state.wing.planes.push({...lost})
    state.facing.push(0)
  }
  // With 2,613 retired slots and one live aircraft the current state fits,
  // but there is no longer room to guarantee another aircraft's patrol.
  for(let i=0;i<2613;i++)retire()
  assert.equal(validFlights(game),true)
  denied(game,0,train(base),'queue')
  retire()
  retire()
  assert.equal(validFlights(game),false)
  for(let i=0;i<2;i++){
    state.wing.planes.pop()
    state.facing.pop()
  }
  assert.equal(command(game,0,dispatch(base,-13,28)),null)
  step(game)
  assert.equal(aircraft(game)[0].id,0)
})

test('loaded landing queue serves the waiting pilot before the next departure',()=>{
  const game=createGame(2,{profile:'EE',startEpoch:10})
  const base=field(game,0,-12,32)
  const fog=updateVision(game),data={game,fog,seats:['a','b'],version:1,replay:recordFrom(game,fog)}
  function order(cmd){
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,data.replay.orders.length+1,cmd)
  }
  for(let i=0;i<3;i++){
    order(train(base))
    advance(game,100)
  }
  for(let i=0;i<2;i++)order(dispatch(base,-11,32,i))
  advance(game,2)
  order(dispatch(base,-9,32,2))
  for(let i=0;i<2;i++)order(recall(base,i))
  step(game)
  data.fog=updateVision(game,fog)
  const {payload,format}=encodeMatch(data)
  const loaded=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(loaded)
  const phases=()=>flightView(loaded.game,0,false,()=>false).flight.planes.map(p=>p.phase)
  assert.deepEqual(phases(),['Hangar','Waiting','Queued'])
  step(loaded.game)
  assert.deepEqual(phases(),['Hangar','Hangar','Queued'])
  step(loaded.game)
  assert.deepEqual(phases(),['Hangar','Hangar','Patrol'])
  assert.equal(checksum(replay(loaded.replay,loaded.game.tick)),checksum(loaded.game))
})

test('private flight history reports only changes to the current owner’s landing slots',()=>{
  const flight=(...homes)=>({owner:0,planes:homes.map((home,id)=>({home,id}))})
  const original=flight(20,20,20),split=flight(22,null,null)
  assert.deepEqual(flightMessages(original,split,0,'de'),[
    'Kein erreichbarer freier Landeplatz · #2, #3',
    'Jäger zum Ausweichplatz umgeleitet · #1'
  ])
  assert.deepEqual(flightMessages(split,structuredClone(split),0,'en'),[])
  assert.deepEqual(flightMessages(split,flight(22,23),0,'en'),[
    'Fighters diverted to another airfield · #2',
    'Fighters lost without a landing slot · #3'
  ])
  assert.deepEqual(flightMessages(undefined,split,0,'de'),['Kein erreichbarer freier Landeplatz · #2, #3'])
  assert.deepEqual(flightMessages(split,undefined,0,'en'),[])
  assert.deepEqual(flightMessages(original,split,1,'de'),[])
  assert.deepEqual(flightMessages(split,{owner:1,planes:[]},1,'en'),[])
})

function stingerPair(profile){
  const game=createGame(2,{profile,startEpoch:12,stock:'deathmatch'})
  const base=field(game,1,-5,25)
  const barracks=game.entities.find(e=>e.type==='barracks'&&e.owner===0)
  assert.equal(command(game,1,train(base)),null)
  assert.equal(command(game,0,{type:'train',kind:'stinger',ids:[barracks.id]}),null)
  advance(game,120)
  const soldier=game.entities.find(e=>e.unit==='stinger')
  Object.assign(soldier,{x:1,z:25})
  assert.equal(soldier.cooldown,0)
  assert.equal(game.wings[1].wing.planes[0].phase,'Hangar')
  assert.equal(command(game,1,dispatch(base,0,25)),null)
  step(game)
  assert.equal(aircraft(game)[0].hp,425)
  return {game,soldier}
}

for(const profile of ['EE','AoC']){
  test(profile+' Stinger fires at the exact edge, reloads and replays after reconnect',()=>{
    const {game,soldier}=stingerPair(profile)
    const fog=updateVision(game),data={game,fog,seats:['a','b'],version:1,replay:recordFrom(game,fog)}
    function tick(){
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
    tick()
    assert.equal(aircraft(game)[0].hp,370)
    assert.equal(soldier.cooldown,8)
    const view=playerView(game,0,data.fog[0])
    assert.equal(view.airDefense,1)
    assert.deepEqual(view.entities.find(e=>e.id===soldier.id).shot,{tick:game.tick,air:true,x:-5,z:25})
    const encoded=encodeMatch(data)
    const saved=JSON.parse(JSON.stringify({...encoded.payload,format:encoded.format}))
    checkSave(saved)
    for(let i=0;i<7;i++)tick()
    assert.equal(aircraft(game)[0].hp,370)
    tick()
    assert.equal(aircraft(game)[0].hp,315)
    advance(saved.game,8)
    assert.equal(checksum(saved.game),checksum(game))
    for(let i=0;i<50;i++)tick()
    assert.deepEqual(aircraft(game),[])
    assert.ok(validFlights(game))
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })

  test(profile+' Stinger excludes allies, marching, scouting and legacy games',()=>{
    for(const mode of ['ally','move','scout','legacy','outside']){
      const {game,soldier}=stingerPair(profile)
      if(mode==='ally')game.teams=[0,0]
      if(mode==='legacy')game.volley=1
      if(mode==='outside')soldier.x+=.001
      if(mode==='move')soldier.order={type:'move',x:10,z:25}
      if(mode==='scout')soldier.behaviour='scout'
      step(game)
      assert.equal(aircraft(game)[0].hp,425,mode)
      assert.equal(soldier.cooldown,0,mode)
    }
  })
}

test('simultaneous Stinger fire selects the nearest plane before removing casualties',()=>{
  const {game,soldier}=stingerPair('AoC')
  const state=game.wings[1]
  const first=state.wing.planes[0]
  state.wing.planes.push({...structuredClone(first),id:state.wing.next_id++,position:[0,25],hp:50})
  state.facing.push(0)
  const second={...soldier,id:game.nextId++}
  game.entities.push(second)
  step(game)
  assert.equal(soldier.shot.x,0)
  assert.deepEqual(second.shot,soldier.shot)
  assert.deepEqual(aircraft(game).map(p=>p.hp),[425])
  assert.ok(validFlights(game))
})
