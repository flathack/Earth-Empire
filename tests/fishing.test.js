import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {checkSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay,checkpoint} from '../src/replay.js'
import {updateVision,canTarget,playerView} from '../src/visibility.js'
import {population} from '../web/population.js'
import {checkSite} from '../web/construction.js'

const site={type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891}
const launch={type:'train',kind:'boat'}
function scenario(settings){
  const game=createGame(2,settings),fog=updateVision(game)
  const data={version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
  function send(cmd){
    assert.ok(canTarget(game,data.fog[0],cmd))
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,data.replay.orders.length+1,cmd)
  }
  function run(n){
    for(let i=0;i<n;i++){
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
  }
  function build(position={}){
    send({...site,...position})
    const dock=game.entities.at(-1)
    run(120)
    assert.equal(dock.type,'dock')
    assert.equal(dock.hp,dock.maxHp)
    if(!settings?.startEpoch)assert.equal(dock.hp,2000)
    assert.equal(dock.buildLeft,0)
    return dock
  }
  function train(dock){
    const before=population(game,0)
    send({...launch,ids:[dock.id]})
    assert.equal(population(game,0).reserved,before.reserved+1)
    run(60)
    const boat=game.entities.at(-1)
    assert.equal(boat.type,'boat')
    assert.equal(population(game,0).active,before.active+1)
    return boat
  }
  const school=game.entities.find(e=>e.type==='fish')
  return {game,data,send,run,build,train,school}
}
for(const profile of ['EE','AoC'])test(profile+' free dock placement, paid launch and fishing across save and replay',()=>{
  const {game,data,send,run,build,train,school}=scenario({profile})
  const dock=build()
  assert.deepEqual([dock.x,dock.z],[site.x,site.z])
  const boat=train(dock)
  assert.equal(boat.hp,120)
  assert.equal(game.players[0].wood,550-175-50)
  const start=game.tick
  send({type:'gather',ids:[boat.id],target:school.id})
  run(56)
  assert.ok(boat.load&&boat.order.returning)
  const saved=JSON.parse(JSON.stringify(data))
  checkSave(saved)
  for(const time of [600,3000]){
    const ticks=start+time-game.tick
    run(ticks)
    for(let i=0;i<ticks;i++)step(saved.game)
    const credited=game.players[0].food-1200
    assert.deepEqual([credited,boat.load,school.hp],time===600?[160,16,274]:[450,0,0])
    assert.equal(checksum(game),checksum(saved.game))
    assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  }
  assert.equal(boat.order,null)
  assert.ok(!game.entities.includes(school))
  saved.game.fishing=2
  assert.throws(()=>checkSave(saved),/Fischfangversion/)
})
test('dock restrictions, dry land approach, command ownership and water boundaries',()=>{
  const {game,build,train,send,run,school,data}=scenario()
  for(const pos of [{x:-7.999},{x:-47.001},{z:3.7999},{z:5.5001}]){
    const cmd={...site,...pos}
    assert.equal(checkSite(game.entities,0,'dock',cmd,game.settings).error,'shore')
    assert.equal(command(game,0,cmd),'shore')
  }
  assert.equal(command(createGame(2,{mapType:'plains',seed:42}),0,site),'shore')
  assert.equal(command(createGame(2,{startEpoch:1}),0,site),'epoch')
  assert.equal(game.players[0].wood,550)
  const dock=build({z:3.8})
  assert.ok(game.entities[2].z>=4)
  assert.equal(command(game,0,site),'occupied')
  const boat=train(dock)
  const ids=[boat.id]
  assert.equal(command(game,1,{type:'move',ids,x:-10,z:0}),'ownership')
  assert.equal(command(game,0,{type:'gather',ids:[3],target:school.id}),'target')
  assert.equal(command(game,0,{type:'move',ids,x:12,z:0}),'water')
  assert.equal(command(game,0,{type:'move',ids,x:-12,z:8}),'water')
  const far=game.entities.find(e=>e.type==='fish'&&e.x===-35)
  assert.ok(!canTarget(game,data.fog[0],{type:'gather',ids,target:far.id}))
  assert.ok(!playerView(game,1,data.fog[1]).entities.some(e=>e.id===boat.id))
  send({type:'move',ids,x:-31.123,z:-1.9})
  run(75)
  assert.deepEqual([boat.x,boat.z,boat.order],[-31.123,-1.9,null])
  assert.ok(canTarget(game,data.fog[0],{type:'gather',ids,target:far.id}))
})
test('blocked launch waits and two boats share the last catch without duplication',()=>{
  const {game,send,run,build,train,school}=scenario()
  const dock=build(),a=train(dock)
  send({...launch,ids:[dock.id]})
  run(65)
  assert.equal(dock.queue[0].left,1)
  school.hp=31
  send({type:'gather',ids:[a.id],target:school.id})
  run(6)
  const b=game.entities.at(-1)
  assert.notEqual(a.id,b.id)
  assert.equal(b.type,'boat')
  send({type:'gather',ids:[b.id],target:school.id})
  run(100)
  assert.equal(game.players[0].food,1231)
  assert.ok(!a.order&&!b.order&&!a.load&&!b.load)
})
test('cargo waits after dock loss and redirects to a new reachable dock',()=>{
  const {game,send,run,build,train,school}=scenario()
  const dock=build(),boat=train(dock)
  send({type:'gather',ids:[boat.id],target:school.id})
  run(56)
  assert.equal(boat.load,20)
  dock.hp=0
  run(100)
  assert.equal(game.players[0].food,1200)
  assert.equal(boat.load,20)
  const other=build({x:-22.37})
  assert.ok(other.id!==dock.id)
  run(40)
  assert.ok(game.players[0].food>=1220)
  assert.equal(game.players[0].food+boat.load+school.hp,1650)
})
test('partial cargo survives stop and can be landed once at an owned dock',()=>{
  const {game,send,run,build,train,school,data}=scenario()
  const dock=build(),boat=train(dock),ids=[boat.id]
  send({type:'gather',ids,target:school.id})
  run(30)
  const amount=boat.load
  assert.ok(amount>0&&amount<20)
  send({type:'stop',ids})
  run(20)
  assert.equal(boat.load,amount)
  assert.equal(command(game,0,{type:'unload',ids,target:school.id}),'target')
  send({type:'unload',ids,target:dock.id})
  run(40)
  assert.equal(game.players[0].food,1200+amount)
  assert.equal(boat.load,0)
  assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
})
for(const profile of ['EE','AoC'])test(profile+' upgrades preserve health, catch, identity and future launches',()=>{
  const {game,send,run,build,train,school}=scenario({profile,startEpoch:13,stock:'deathmatch'})
  const dock=build(),boat=train(dock),p=game.players[0]
  const order={type:'upgrade',kind:'boat',ids:[dock.id]}
  const {food,wood}=p
  send(order)
  assert.equal(command(game,0,order),'queued')
  send({type:'cancel',kind:'refit',ids:order.ids})
  assert.deepEqual([p.food,p.wood],[food,wood])
  send({type:'gather',ids:[boat.id],target:school.id})
  run(30)
  send({type:'stop',ids:[boat.id]})
  // Isolate refit scaling after sailing outside the repair field.
  assert.ok(Math.hypot(boat.x-dock.x,boat.z-dock.z)>6)
  boat.hp=60
  const amount=boat.load
  let sum=0
  for(const [cost,max] of [[50,280],[105,420],[150,700],[130,900]]){
    send(order)
    run(90)
    sum+=cost
    assert.deepEqual([p.food,p.wood],[food-sum,wood-sum])
    assert.deepEqual([boat.hp,boat.maxHp,boat.load],[max/2,max,amount])
  }
  assert.equal(command(game,0,order),'epoch')
  const later=train(dock)
  assert.deepEqual([later.level,later.hp],[4,900])
})
