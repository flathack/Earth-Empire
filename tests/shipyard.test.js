import test from 'node:test'
import assert from 'node:assert/strict'
import {repairCoverage} from '../web/shipyard.js'
import {command,step,createGame} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'

function run(game,n){
  for(let i=0;i<n;i++)step(game)
}
function yard(profile,startEpoch,kind){
  const game=createGame(2,{profile,startEpoch,stock:'deathmatch'})
  const build=(kind,x,z)=>{
    assert.equal(command(game,0,{type:'build',ids:[3],kind,x,z}),null)
    const site=game.entities.at(-1)
    run(game,200)
    assert.equal(site.buildLeft,0)
    return site
  }
  const university=build('university',-17,9)
  const dock=build('dock',-12.12345,4.23891)
  assert.equal(command(game,0,{type:'train',kind,ids:[dock.id]}),null)
  run(game,kind==='transport'?100:80)
  const boat=game.entities.at(-1)
  assert.equal(boat.type,'boat')
  assert.equal(!!boat.transport,kind==='transport')
  boat.hp=10
  return {game,dock,boat,university}
}

for(const profile of ['EE','AoC'])for(const [epoch,kind,wood,gold,iron,old,rate] of [
  [5,'cofferdam',100,50,0,1,2],[8,'dryDock',100,75,0,2,5],[11,'divingGear',250,0,100,5,9]
])test(profile+' repairs during '+kind+', completion, save and replay',()=>{
  const {game,dock,boat,university}=yard(profile,epoch,profile==='EE'?'boat':'transport')
  const fog=updateVision(game),p=game.players[0]
  const data={game,seats:['a','b'],version:1,fog,replay:recordFrom(game,fog)}
  const cmd={type:'research',ids:[university.id],kind}
  const before=[p.wood,p.gold,p.iron]
  assert.equal(command(game,0,{...cmd,ids:[dock.id]}),'site')
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  assert.equal(command(game,0,cmd),'queued')
  assert.deepEqual([p.wood+wood,p.gold+gold,p.iron+iron],before)
  run(game,49)
  assert.equal(boat.hp,10+4*old)
  data.fog=updateVision(game,data.fog)
  const saved=JSON.parse(JSON.stringify(data))
  checkSave(saved)
  step(game)
  step(saved.game)
  assert.equal(boat.hp,10+4*old+rate)
  assert.equal(checksum(game),checksum(saved.game))
  assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  assert.equal(command(game,0,cmd),'epoch')
  boat.hp=boat.maxHp-1
  run(game,10)
  assert.equal(boat.hp,boat.maxHp)
  assert.deepEqual([p.wood+wood,p.gold+gold,p.iron+iron],before)
})

test('only completed allied docks count and the strongest field wins once',()=>{
  const {game,dock,boat}=yard('EE',11,'boat')
  boat.owner=1
  run(game,10)
  assert.equal(boat.hp,10)
  game.teams=[0,0]
  // Keep a third hostile seat so the match is not over at the next tick.
  game.players.push(structuredClone(game.players[1]))
  game.teams.push(2)
  game.entities.push({...game.entities.find(e=>e.type==='town'),owner:2,id:game.nextId++})
  game.players[1].tech.push('divingGear')
  const second={...dock,owner:1,id:game.nextId++,buildLeft:1}
  game.entities.push(second)
  run(game,10)
  assert.equal(boat.hp,15)
  second.buildLeft=0
  run(game,10)
  assert.equal(boat.hp,24)
  second.hp=0
  run(game,10)
  assert.equal(boat.hp,29)
  boat.hp=0
  run(game,10)
  assert.ok(!game.entities.includes(boat))
})

test('historic matches cannot research or receive automatic repairs',()=>{
  const {game,boat,university}=yard('EE',5,'boat')
  const fog=updateVision(game)
  const data={game,seats:['a','b'],version:1,fog,replay:recordFrom(game,fog)}
  delete game.shipyard
  assert.throws(()=>checkSave(data),IncompatibleSave)
  delete data.replay.initial.game.shipyard
  checkSave(data)
  assert.equal(command(game,0,{type:'research',kind:'cofferdam',ids:[university.id]}),'invalid')
  run(game,10)
  assert.equal(boat.hp,10)
})

test('repairs follow a sailing transport without healing or disclosing passengers',()=>{
  const {game,boat,dock}=yard('AoC',5,'transport')
  const citizen=game.entities.find(e=>e.id===3)
  citizen.hp=17
  assert.equal(command(game,0,{type:'board',ids:[3],target:boat.id}),null)
  run(game,10)
  assert.equal(boat.hp,11)
  assert.equal(boat.passengers[0].hp,17)
  const enemy=playerView(game,1,{vision:'2'.repeat(10000),known:[]})
  const seen=enemy.entities.find(e=>e.id===boat.id)
  assert.equal(seen.hp,11)
  assert.ok(!('passengers' in seen))
  assert.equal(command(game,0,{type:'move',ids:[boat.id],x:-24,z:-1.6}),null)
  run(game,110)
  assert.ok(Math.hypot(boat.x-dock.x,boat.z-dock.z)>6)
  const away=boat.hp
  run(game,20)
  assert.equal(boat.hp,away)
  assert.equal(boat.passengers[0].hp,17)
})

test('reject duplicate research, orphan upgrades and pending duplicate completions on load',()=>{
  const {game,university}=yard('EE',8,'boat')
  const fog=updateVision(game)
  const data={game,seats:['a','b'],version:1,fog,replay:recordFrom(game,fog)}
  assert.equal(command(game,0,{type:'research',ids:[university.id],kind:'dryDock'}),null)
  checkSave(data)
  for(const change of [
    d=>d.game.players[0].tech.push('cofferdam'),
    d=>d.game.players[0].tech.push('dryDock'),
    d=>d.game.players[0].tech.push('missing'),
    d=>d.game.players[0].tech.push('divingGear'),
    d=>d.replay.initial.game.players[0].tech.push('oilLamp'),
    d=>d.game.players[0].tech.splice(d.game.players[0].tech.indexOf('cofferdam'),1),
    d=>d.game.entities.find(e=>e.id===university.id).queue.push({kind:'dryDock'}),
    d=>d.game.entities.find(e=>e.type==='town').queue.push({kind:'dryDock'}),
  ]){
    const altered=structuredClone(data)
    change(altered)
    assert.throws(()=>checkSave(altered),/Forschungsstand/)
  }
})

for(const profile of ['EE','AoC'])for(const kind of ['boat','transport']){
  test(profile+' '+kind+' repair range follows mutual diplomacy and visible, completed docks',()=>{
    const {game,dock,boat}=yard(profile,11,kind)
    game.players.push(structuredClone(game.players[1]))
    game.entities.push({...game.entities.find(e=>e.type==='town'),owner:2,id:game.nextId++})
    Object.assign(game,{teams:[0,1,2],diplomacy:1,stances:[2,0,0]})
    boat.owner=1
    boat.x=dock.x
    boat.z=dock.z-6
    function covered(){
      const view=playerView(game,1,updateVision(game)[1])
      assert.equal(view.players[0],null)
      return repairCoverage(view,view.entities.find(e=>e.id===boat.id))
    }
    assert.equal(covered(),false)
    run(game,10)
    assert.equal(boat.hp,10)
    game.stances[1]=1
    assert.equal(covered(),true)
    run(game,10)
    assert.equal(boat.hp,15)
    for(const flags of [{buildLeft:1},{planned:true},{remembered:true},{hp:0}]){
      assert.equal(repairCoverage({...game,entities:[{...dock,...flags}]},boat),false)
    }
    assert.equal(repairCoverage({...game,shipyard:undefined},boat),false)
    boat.z-=.00001
    assert.equal(covered(),false)
    run(game,10)
    assert.equal(boat.hp,15)
    boat.z+=1
    game.stances[0]=0
    assert.equal(covered(),false)
    run(game,10)
    assert.equal(boat.hp,15)
  })
}
