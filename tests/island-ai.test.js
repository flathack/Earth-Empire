import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame,withRoles} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {botCommands} from '../src/bot.js'
import {runComputers} from '../src/computers.js'
import {recordFrom,checkpoint,checksum,replay} from '../src/replay.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {counter,expedition} from '../src/expedition.js'
import {defaultTroop} from '../web/army.js'

function match(profile,terrainKind){
  const game=withRoles(createGame(2,{profile,terrainKind,mapType:'generated',difficulty:'hard',
    mapSize:0,seed:42}),['human','computer'])
  const fog=updateVision(game)
  return {game,fog,version:1,seats:['seat','computer'],solo:true,replay:recordFrom(game,fog)}
}

function advance(data,until){
  const {game}=data
  while(game.tick<until&&game.winner===null){
    runComputers(data,(game,seat,cmd)=>{
      assert.equal(command(game,seat,cmd),null,JSON.stringify(cmd))
      return null
    })
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
  }
}

for(const profile of ['EE','AoC'])for(const kind of [4,5]){
  test(profile+' island '+kind+' lands through normal orders after a mid-voyage save',()=>{
    const data=match(profile,kind)
    const view=playerView(data.game,1,data.fog[1])
    assert.equal(view.players[0],null)
    assert.ok(!view.entities.some(e=>e.owner===0))
    const first=botCommands(view,1)
    assert.ok(first.some(c=>c.kind==='dock'))
    assert.deepEqual(botCommands({...view,transport:undefined},1).filter(c=>c.kind==='dock'),[])
    advance(data,420)
    const ship=data.game.entities.find(e=>e.transport)
    assert.ok(ship.order&&ship.passengers.length)
    const {payload,format}=encodeMatch(data)
    const loaded=JSON.parse(JSON.stringify({...payload,format}))
    checkSave(loaded)
    advance(loaded,850)
    advance(data,850)
    const {orders}=data.replay
    for(const type of ['board','disembark','attack'])assert.ok(orders.some(o=>o.cmd.type===type),type)
    assert.deepEqual(loaded.replay.orders,orders)
    assert.equal(checksum(loaded.game),checksum(data.game))
    assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  })
}

test('counter training is limited to the visible type and affordable options',()=>{
  const game=createGame(2,{profile:'EE',startEpoch:5,stock:'deathmatch'})
  const p=game.players[0],line=defaultTroop('EE',p)
  assert.equal(counter('EE',p,null,line,p),line)
  assert.equal(counter('EE',p,{unit:'phalanx'},line,p).id,'barbarian')
  assert.equal(counter('EE',p,{unit:'phalanx'},line,{food:0,iron:0,gold:0}),line)
})

for(const profile of ['EE','AoC'])test(profile+' visible soldiers change regular-map training to the affordable counter',()=>{
  const game=createGame(2,{profile,startEpoch:5,stock:'deathmatch'})
  const p=game.players[0]
  Object.assign(p,{food:2000,wood:2000,stone:2000,gold:2000,iron:2000})
  const town=game.entities.find(e=>e.type==='town'&&e.owner===0)
  const barracks=game.entities.find(e=>e.type==='barracks'&&e.owner===0)
  const enemy=game.entities.find(e=>e.type==='soldier'&&e.owner===1)
  Object.assign(enemy,{x:town.x+30,z:town.z,unit:'phalanx'})
  const hidden=playerView(game,0,updateVision(game)[0])
  assert.notEqual(botCommands(hidden,0).find(cmd=>cmd.type==='train'&&cmd.ids.includes(barracks.id))?.kind,'barbarian')
  Object.assign(enemy,{x:town.x+4,z:town.z})
  const visible=playerView(game,0,updateVision(game)[0])
  const train=botCommands(visible,0).find(cmd=>cmd.type==='train'&&cmd.ids.includes(barracks.id))
  assert.equal(train.kind,'barbarian')
  // A remembered contact or insufficient stock keeps the default line.
  visible.entities.find(e=>e.id===enemy.id).remembered=true
  assert.notEqual(botCommands(visible,0).find(cmd=>cmd.type==='train'&&cmd.ids.includes(barracks.id))?.kind,'barbarian')
  p.iron=0
  p.food=0
  const poor=playerView(game,0,updateVision(game)[0])
  const fallback=botCommands(poor,0).find(cmd=>cmd.type==='train'&&cmd.ids.includes(barracks.id))
  assert.ok(!fallback||fallback.kind!=='barbarian')
})

test('outnumbered wounded soldiers return to their beach while the guard defends home',()=>{
  const {game,fog}=match('EE',5)
  const view=structuredClone(playerView(game,1,fog[1]))
  const own=view.entities.filter(e=>e.owner===1)
  const town=own.find(e=>e.type==='town')
  const {beach}=expedition(view,town,own)
  const [guard,wounded]=own.filter(e=>e.type==='soldier')
  Object.assign(wounded,{x:-town.x,z:-town.z,hp:1})
  const foe=(id,e)=>({...e,id,owner:0})
  view.entities.push(foe(801,guard),foe(802,wounded),foe(803,wounded))
  const orders=botCommands(view,1)
  assert.ok(orders.some(c=>c.type==='attack'&&c.ids.includes(guard.id)&&c.target===801))
  assert.ok(orders.some(c=>c.type==='move'&&c.ids.includes(wounded.id)&&c.x===beach.x&&c.z===beach.z))
  assert.ok(!orders.some(c=>c.type==='attack'&&c.ids.includes(wounded.id)))
})

for(const profile of ['EE','AoC'])test(profile+' island soldiers prioritize visible land targets and never chase a boat into the sea',()=>{
  const {game,fog}=match(profile,4)
  const view=structuredClone(playerView(game,1,fog[1]))
  const own=view.entities.filter(e=>e.owner===1)
  const town=own.find(e=>e.type==='town')
  const [spear,archer]=own.filter(e=>e.type==='soldier')
  Object.assign(spear,{x:-town.x,z:-town.z,unit:'spearman'})
  Object.assign(archer,{x:spear.x,z:spear.z,unit:'bowman'})
  const boat={id:800,type:'boat',owner:0,x:spear.x+3,z:spear.z,hp:240,transport:true}
  const land={id:801,type:'town',owner:0,x:spear.x-4,z:spear.z,hp:4000}
  const other={...boat,id:802,x:spear.x+3.4}
  view.entities.push(other,boat,land)
  const orders=()=>botCommands(view,1)
  const attacks=()=>orders().filter(c=>c.type==='attack')
  assert.deepEqual(attacks(),[{type:'attack',ids:[spear.id,archer.id],target:land.id}])
  land.remembered=true
  assert.deepEqual(attacks(),[{type:'attack',ids:[archer.id],target:boat.id}])
  assert.ok(orders().some(c=>c.type==='move'&&c.engage&&c.ids.includes(spear.id)))
  archer.order={type:'attack',target:boat.id}
  assert.deepEqual(attacks(),[])
  boat.x+=10
  other.remembered=true
  assert.deepEqual(attacks(),[])
  assert.ok(orders().some(c=>c.type==='move'&&c.ids.includes(archer.id)))
  boat.x-=10
  archer.unit='stinger'
  assert.deepEqual(attacks(),[])
  archer.unit='bowman'
  archer.order=null
  boat.owner=1
  boat.passengers=[]
  assert.deepEqual(attacks(),[])
})

test('an offshore transport alone does not prevent embarkation',()=>{
  const {game,fog}=match('EE',4)
  const view=structuredClone(playerView(game,1,fog[1]))
  const own=view.entities.filter(e=>e.owner===1)
  const town=own.find(e=>e.type==='town')
  const {port,rally}=expedition(view,town,own)
  const [ready,guard]=own.filter(e=>e.type==='soldier')
  Object.assign(ready,rally)
  guard.order={type:'attack',target:901}
  view.tick=900
  view.entities.push({type:'boat',id:900,transport:true,owner:1,...port,passengers:[],hp:240},
    {type:'boat',id:901,transport:true,owner:0,x:port.x,z:port.z+5,hp:240})
  const commands=botCommands(view,1)
  assert.ok(commands.some(c=>c.type==='board'&&c.ids.includes(ready.id)))
  assert.ok(!commands.some(c=>c.type==='attack'&&c.ids.includes(ready.id)))
  assert.ok(commands.some(c=>c.type==='move'&&c.ids.includes(guard.id)&&c.x===rally.x&&c.z===rally.z))
})
