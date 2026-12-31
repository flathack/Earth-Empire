import {sail} from '../src/fishing.js'
import {terrainPath} from '../web/terrain-rules.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {command,costs,step,createGame,withRoles} from '../src/sim.js'
import {canTarget,playerView,updateVision} from '../src/visibility.js'
import {farmOrder} from '../src/bot-farms.js'
import {botCommands} from '../src/bot.js'
import {runComputers} from '../src/computers.js'
import {recordFrom,recordOrder,checkpoint,checksum,replay} from '../src/replay.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {purchaseOrders} from '../src/purchases.js'
import {expedition,breachTarget} from '../src/expedition.js'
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
  const view=playerView(game,0,updateVision(game)[0])
  const pick=(enemy,stock)=>purchaseOrders({view,player:0,barracks:[],workers:[],troops:[],
    own:[],enemy,visible:enemy?[enemy]:[],level:{limit:10},required:2,aboard:0},{...stock},[]).troop
  assert.equal(pick(null,p),line)
  assert.equal(pick({unit:'phalanx'},p).id,'barbarian')
  assert.equal(pick({unit:'phalanx'},{food:0,iron:0,gold:0}),line)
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

for(const profile of ['EE','AoC'])test(profile+' outnumbered wounded soldiers return to their beach while the guard defends home',()=>{
  const {game,fog}=match(profile,5)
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
  const {site,port,rally}=expedition(view,town,own)
  // The rally point uses the gangway of the completed home dock.
  view.entities.push({type:'dock',id:902,owner:1,...site,hp:2000,queue:[]})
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

test('two ferries split a muster, leave a guard and reserve non-overlapping landing places',()=>{
  const {game,fog}=match('EE',4)
  const view=structuredClone(playerView(game,1,fog[1]))
  const own=view.entities.filter(e=>e.owner===1)
  const town=own.find(e=>e.type==='town')
  const {site,port,rally,sea}=expedition(view,town,own)
  // The rally point uses the gangway of the completed home dock.
  view.entities.push({type:'dock',id:902,owner:1,...site,hp:2000,queue:[]})
  const model=own.find(e=>e.type==='soldier')
  view.entities=view.entities.filter(e=>e.type!=='soldier')
  const army=Array.from({length:7},(_,i)=>({...model,...rally,id:700+i}))
  const ships=[800,801].map(id=>({type:'boat',id,owner:1,transport:true,...port,passengers:[],hp:240}))
  view.entities.push(...army,...ships)
  view.tick=900
  const loads=botCommands(view,1).filter(c=>c.type==='board')
  assert.deepEqual(loads.map(c=>c.ids.length),[4,2])
  assert.equal(new Set(loads.flatMap(c=>c.ids)).size,6)
  for(const cmd of loads)assert.equal(command(view,1,cmd),null)
  for(const ship of ships)Object.assign(ship,sea)
  const before=structuredClone(view)
  const land=botCommands(view,1).filter(c=>c.type==='disembark')
  assert.deepEqual(view,before)
  assert.equal(land.length,2)
  for(const cmd of land)assert.equal(command(view,1,cmd),null)
  const landed=view.entities.filter(e=>e.type==='soldier'&&e.id!==706)
  assert.equal(landed.length,6)
  for(const a of landed)for(const b of landed)
    if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.7)
})

test('AoC ferry unloads after the last outpost falls and the duel replays to victory',()=>{
  const game=withRoles(createGame(2,{profile:'AoC',terrainKind:4,mapType:'generated',
    difficulty:'easy',mapSize:0,seed:42,startEpoch:3,stock:'river'}),['computer','computer'])
  game.transport=3 // Reproduce the original economy and event sequence at this tick.
  game.shoreSites=1 // Historical launches only checked one metre between vessels.
  const fog=updateVision(game),data={game,fog,replay:recordFrom(game,fog)}
  advance(data,6000)
  assert.notEqual(game.winner,null)
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  const loads=data.replay.orders.filter(o=>o.cmd.type==='board')
  for(const player of [0,1]){
    assert.equal(new Set(loads.filter(o=>o.player===player).map(o=>o.cmd.target)).size,2)
  }
})

test('without a base the stationary guard keeps the ferry route stable across reloading and boarding',()=>{
  const {game,fog}=match('AoC',4)
  const view=structuredClone(playerView(game,1,fog[1]))
  const [guard,passenger]=view.entities.filter(e=>e.type==='soldier')
  const town=view.entities.find(e=>e.type==='town')
  Object.assign(guard,{x:town.x,z:town.z})
  const ship={type:'boat',id:900,transport:true,owner:1,passengers:[],hp:240}
  view.entities=[passenger,ship,guard]
  view.tick=900
  const plan=()=>expedition(view,undefined,view.entities)
  const route=plan()
  assert.equal(route.guard,guard)
  Object.assign(ship,route.port)
  Object.assign(passenger,route.rally)
  const board=botCommands(view,1).find(c=>c.type==='board')
  assert.deepEqual(board.ids,[passenger.id])
  assert.equal(command(view,1,board),null)
  assert.deepEqual(plan().sea,route.sea)
  const orders=botCommands(view,1)
  assert.deepEqual(orders,botCommands(structuredClone(view),1))
  assert.ok(orders.some(c=>c.type==='move'&&c.ids.includes(ship.id)&&c.x===route.sea.x&&c.z===route.sea.z))
  guard.z+=2
  const moved=plan()
  const restored=structuredClone(view)
  assert.deepEqual(moved,expedition(restored,undefined,restored.entities))
  assert.notDeepEqual(moved.port,route.port)
  ship.passengers=[]
  Object.assign(passenger,route.beach)
  view.entities.push(passenger)
  assert.equal(plan().guard,undefined)
})

test('small-island reserves fund a second ferry only after protecting the early economy',()=>{
  const {game,fog}=match('EE',5)
  const view=structuredClone(playerView(game,1,fog[1]))
  const own=view.entities.filter(e=>e.owner===1)
  const town=own.find(e=>e.type==='town')
  const {site,port}=expedition(view,town,own)
  const dock={type:'dock',id:900,owner:1,...site,queue:[],hp:2000,maxHp:2000}
  const ship={type:'boat',id:901,owner:1,...port,transport:true,passengers:[],hp:240}
  const troop=own.find(e=>e.type==='soldier')
  for(let id=902;id<906;id++)ship.passengers.push({...troop,id})
  view.entities.push(dock,ship)
  const train=()=>botCommands(view,1).find(c=>c.kind==='transport')
  const reserve=costs.dock.wood+3*costs.transport.wood
  const p=view.players[1]
  p.epoch=4
  p.wood=reserve
  assert.equal(train(),undefined)
  p.epoch=5
  p.wood--
  assert.equal(train(),undefined)
  p.wood++
  const order=train()
  assert.deepEqual(order,{type:'train',ids:[dock.id],kind:'transport'})
  assert.equal(command(view,1,order),null)
  assert.equal(p.wood,reserve-costs.transport.wood)
  assert.equal(train(),undefined)
})

for(const revision of [3,4])test('late reinforcements respect the ramp and convoy deadline, shoreSites '+revision,()=>{
  const {game,fog}=match('AoC',5)
  const view=structuredClone(playerView(game,1,fog[1]))
  const own=view.entities.filter(e=>e.owner===1)
  const town=own.find(e=>e.type==='town')
  const {port,sea}=expedition(view,town,own)
  const troop=own.find(e=>e.type==='soldier')
  const lead={type:'boat',id:900,transport:true,owner:1,...port,passengers:[{...troop,id:902}],hp:240}
  view.shoreSites=revision
  const escort={...lead,id:901,passengers:[],x:port.x+15}
  view.entities.push(escort,lead)
  view.players[1].epoch=5
  const departs=()=>botCommands(view,1).some(c=>c.type==='move'&&c.ids.includes(900)&&c.x===sea.x&&c.z===sea.z)
  view.tick=2990
  for(let i=0;i<2;i++){
    view.entities.reverse()
    escort.x=port.x+15
    assert.ok(!departs())
    escort.x=port.x+10
    assert.equal(departs(),revision===4)
  }
  escort.x=port.x+15
  view.tick=3000
  assert.ok(departs())
  view.tick=3010
  escort.passengers.push({...troop,id:903})
  assert.ok(departs())
})

test('a granary can move one passenger beyond reach before boarding in the same tick',()=>{
  const game=withRoles(createGame(2,{profile:'EE',terrainKind:5,mapType:'generated',
    difficulty:'medium',mapSize:0,seed:42,startEpoch:3,stock:'river'}),['computer','computer'])
  game.transport=3 // Reproduce the original economy and event sequence at this tick.
  game.shoreSites=1 // Historical launches only checked one metre between vessels.
  delete game.volley // Preserve the recorded pre-volley combat timeline.
  const fog=updateVision(game)
  const data={game,fog,replay:recordFrom(game,fog)}
  advance(data,2320)
  const orders=botCommands(playerView(game,0,data.fog[0],false),0)
  assert.ok(orders.some(cmd=>cmd.kind==='granary'))
  assert.ok(orders.some(cmd=>cmd.type==='board'))
  advance(data,2331)
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

test('crowded small islands sustain two working fields after berries run low',()=>{
  const game=withRoles(createGame(2,{profile:'EE',terrainKind:5,mapType:'generated',
    difficulty:'easy',mapSize:0,seed:42,startEpoch:3,stock:'river'}),['computer','computer'])
  game.transport=3 // Reproduce the original economy and event sequence at this tick.
  game.shoreSites=1 // Historical launches only checked one metre between vessels.
  const fog=updateVision(game)
  const data={game,fog,replay:recordFrom(game,fog)}
  advance(data,2120)
  const view=structuredClone(playerView(game,0,data.fog[0]))
  const own=view.entities.filter(e=>e.owner===0)
  const town=own.find(e=>e.type==='town')
  const workers=own.filter(e=>e.type==='villager')
  const resources=view.entities.filter(e=>e.owner===-1&&!e.remembered)
  const order=(snapshot,enemies=[])=>farmOrder(snapshot,town,own,workers,resources,enemies)
  assert.equal(order(view)?.kind,'granary')
  assert.equal(order(view,[{type:'soldier',owner:1,x:town.x,z:town.z}]),undefined)
  assert.equal(order({...view,vision:'0'.repeat(view.vision.length)}),undefined)
  assert.equal(order({...view,players:[{wood:0},null]}),undefined)
  advance(data,3500)
  for(const owner of [0,1]){
    const own=game.entities.filter(e=>e.owner===owner)
    const town=own.find(e=>e.type==='town')
    const depot=own.find(e=>e.type==='granary'&&!e.buildLeft)
    assert.ok(depot)
    assert.ok(Math.abs(Math.hypot(depot.x-town.x,depot.z-town.z)-8)>.01)
    const fields=own.filter(e=>e.type==='farm'&&!e.buildLeft&&e.granary===depot.id)
    assert.ok(fields.length>=2)
    assert.ok(Math.hypot(fields[0].x-fields[1].x,fields[0].z-fields[1].z)>4)
    for(const field of fields.slice(0,2))
      assert.ok(own.some(e=>e.type==='villager'&&e.order?.type==='gather'&&e.order.target===field.id))
  }
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

test('the landing group focuses a nearby wounded defender after the opening',()=>{
  const {game,fog}=match('EE',5)
  const view=structuredClone(playerView(game,1,fog[1]))
  const own=view.entities.filter(e=>e.owner===1)
  const town=own.find(e=>e.type==='town')
  const soldiers=own.filter(e=>e.type==='soldier')
  for(const [i,soldier] of soldiers.entries())
    Object.assign(soldier,{x:-town.x+i,z:-town.z})
  const [lead]=soldiers
  const defender=(id,dx,hp)=>({...lead,owner:0,id,x:lead.x+dx,hp,maxHp:100})
  const near=defender(801,-1,100),weak=defender(802,3,20)
  view.entities.push(near,weak)
  const target=()=>botCommands(view,1).find(o=>o.type==='attack'&&o.ids.includes(lead.id))?.target
  view.tick=2990
  assert.equal(target(),near.id)
  view.tick=3000
  assert.equal(target(),weak.id)
  view.entities.reverse()
  assert.equal(target(),weak.id)
  weak.remembered=true
  assert.equal(target(),near.id)
  weak.remembered=false
  weak.x=lead.x+9
  assert.equal(target(),near.id)
})

test('the last two soldiers meet after their towns fall and the pickup replays',()=>{
  const game=withRoles(createGame(2,{profile:'EE',terrainKind:4,mapType:'generated',
    difficulty:'medium',mapSize:0,seed:17,startEpoch:3,stock:'river'}),['computer','computer'])
  game.transport=3 // Reproduce the original economy and event sequence at this tick.
  game.shoreSites=1 // Historical launches only checked one metre between vessels.
  delete game.volley // Preserve the recorded pre-volley combat timeline.
  const fog=updateVision(game),data={game,fog,replay:recordFrom(game,fog)}
  advance(data,2910)
  assert.equal(game.winner,null)
  assert.ok(!game.entities.some(e=>['town','settlement','barracks'].includes(e.type)))
  const ships=game.entities.filter(e=>e.transport)
  const soldiers=game.entities.filter(e=>e.type==='soldier')
  assert.ok(ships.some(e=>e.passengers.length===1&&!e.order))
  assert.equal(soldiers.length+ships.reduce((n,e)=>n+e.passengers.length,0),2)
  const restored=JSON.parse(JSON.stringify(data))
  advance(data,5000)
  advance(restored,5000)
  assert.notEqual(game.winner,null)
  assert.deepEqual(restored.replay.orders,data.replay.orders)
  assert.equal(checksum(restored.game),checksum(game))
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

test('only visible workers draw an established landing group away from the guard',()=>{
  const {game,fog}=match('EE',4)
  const view=structuredClone(playerView(game,1,fog[1]))
  const town=view.entities.find(e=>e.type==='town')
  const soldiers=view.entities.filter(e=>e.type==='soldier')
  const point={x:-town.x,z:-town.z}
  for(const s of soldiers)Object.assign(s,point)
  const guard={...soldiers[0],owner:0,id:801}
  const worker={...guard,type:'villager',id:802}
  view.entities.push(guard,worker)
  const target=()=>botCommands(view,1).find(o=>o.type==='attack')?.target
  view.tick=12000
  assert.equal(target(),guard.id)
  view.entities.push({...soldiers[0],id:803})
  assert.equal(target(),worker.id)
  worker.remembered=true
  assert.equal(target(),guard.id)
})

test('funded small-island expansion protects cargo, the harbour reserve and the town',()=>{
  const game=withRoles(createGame(2,{profile:'EE',terrainKind:5,mapType:'generated',
    difficulty:'medium',mapSize:0,seed:42,startEpoch:3,stock:'river'}),['computer','computer'])
  game.transport=3 // Reproduce the original economy and event sequence at this tick.
  game.shoreSites=1 // Historical launches only checked one metre between vessels.
  delete game.volley // Preserve the recorded pre-volley combat timeline.
  const fog=updateVision(game)
  const data={game,fog,replay:recordFrom(game,fog)}
  advance(data,3060)
  const view=structuredClone(playerView(game,1,data.fog[1],false))
  const own=type=>view.entities.find(e=>e.owner===1&&e.type===type)
  const town=own('town'),dock=own('dock')
  const build=v=>botCommands(v,1).find(o=>o.type==='build'&&o.kind==='barracks')
  const order=build(view)
  assert.ok(order)
  assert.ok(Math.hypot(order.x-dock.x,order.z-dock.z)<=8)
  assert.ok(Math.abs(Math.hypot(order.x-town.x,order.z-town.z)-10)<1e-8)
  assert.equal(view.entities.find(e=>e.id===order.ids[0]).load,0)
  const spare=structuredClone(view)
  const cutter=spare.entities.find(e=>e.owner===1&&e.type==='villager'&&
    spare.entities.some(t=>t.id===e.order?.target&&t.type==='tree'))
  cutter.load=0
  cutter.order.returning=false
  // Put the cutter after the empty miner to check the economic priority.
  spare.entities.splice(spare.entities.indexOf(cutter),1)
  spare.entities.push(cutter)
  assert.deepEqual(build(spare).ids,[cutter.id])
  for(const [key,value] of Object.entries({wood:999,food:1199,gold:624,iron:624})){
    const short=structuredClone(view)
    short.players[1][key]=value
    assert.equal(build(short),undefined,key)
  }
  const danger=structuredClone(view)
  danger.entities.push({type:'soldier',owner:0,id:99999,hp:100,x:town.x+4,z:town.z})
  assert.equal(build(danger),undefined)
  assert.deepEqual(order,build(JSON.parse(JSON.stringify(view))))
  advance(data,3700)
  assert.equal(game.players[1].epoch,5)
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

test('split survivors scout charted ground on both shores without seeing hidden targets',()=>{
  const {game,fog}=match('AoC',5)
  const view=structuredClone(playerView(game,1,fog[1]))
  const [a,b]=view.entities.filter(e=>e.owner===1&&e.type==='soldier')
  Object.assign(b,{x:-a.x,z:-a.z})
  Object.assign(game.entities.find(e=>e.id===b.id),{x:b.x,z:b.z})
  view.entities=[a,b]
  view.tick=18000
  view.vision='1'.repeat(view.vision.length)
  const moves=botCommands(view,1).filter(o=>o.type==='move')
  assert.equal(moves.length,2)
  for(const soldier of [a,b]){
    const move=moves.find(o=>o.ids.includes(soldier.id))
    assert.ok(Math.abs(Math.hypot(move.x-soldier.x,move.z-soldier.z)-11)<1e-8)
    assert.equal(command(game,1,move),null)
  }
  assert.deepEqual(botCommands(structuredClone(view),1),moves)
  view.entities=[a]
  assert.deepEqual(botCommands(view,1),[])
})

test('a stranded ferry diverts to a visible land contact, ignoring remembered targets',()=>{
  const {game,fog}=match('EE',5)
  const view=structuredClone(playerView(game,1,fog[1]))
  const own=view.entities.filter(e=>e.owner===1)
  const town=own.find(e=>e.type==='town')
  const {port,rally}=expedition(view,town,own)
  const passengers=own.filter(e=>e.type==='soldier').map(e=>({...e,...rally}))
  const ship={id:900,type:'boat',owner:1,transport:true,passengers,hp:240,...port}
  const target={id:901,type:'soldier',owner:0,x:-town.x,z:-town.z,hp:80,maxHp:80}
  view.entities=[ship,{...target,remembered:true}]
  const ferryOrder=v=>botCommands(v,1).find(o=>o.ids.includes(ship.id))
  assert.equal(ferryOrder(view).type,'disembark')
  view.entities=[ship,target]
  const before=structuredClone(view)
  const move=ferryOrder(view)
  assert.equal(move.type,'move')
  assert.deepEqual(view,before)
  assert.deepEqual(move,ferryOrder(JSON.parse(JSON.stringify(view))))
  assert.equal(command(view,1,move),null)
  for(let i=0;i<2000&&ship.order;i++){
    if(sail(ship,ship.order,0,view))ship.order=null
  }
  assert.equal(ship.order,null)
  const unload=ferryOrder(view)
  assert.equal(unload.type,'disembark')
  assert.equal(command(view,1,unload),null)
  assert.equal(ship.passengers.length,0)
  for(const unit of passengers)assert.ok(terrainPath(view.settings,unit,target))
})

for(const [profile,terrainKind,difficulty,seed,transport=6,limit=18000] of [
  ['AoC',4,'easy',42],['EE',5,'medium',42],['EE',5,'easy',42],
  ['EE',4,'medium',17,5], // Original timing and replay remain covered.
  ['EE',4,'medium',17,6,20000] // The wider ferry duel ends at tick 18739.
])test(profile+' fleet economy '+terrainKind+' '+difficulty+' v'+transport+' finishes with replay',()=>{
  const game=withRoles(createGame(2,{profile,terrainKind,mapType:'generated',difficulty,
    mapSize:0,seed,startEpoch:3,stock:'river'}),['computer','computer'])
  game.transport=transport
  game.shoreSites=3 // Preserve the pre-priority fleet timings and replay.
  const fog=updateVision(game),data={game,fog,replay:recordFrom(game,fog)}
  advance(data,limit)
  assert.notEqual(game.winner,null)
  for(const seat of [0,1]){
    const orders=data.replay.orders.filter(o=>o.player===seat)
    assert.ok(orders.some(o=>o.cmd.type==='disembark'))
    assert.ok(orders.some(o=>o.cmd.type==='attack'))
  }
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

// A valid two-seat solo save requires one human seat. Drive that seat
// with the same AI and visible targets, recording normal player commands.
function duelUntil(data,until){
  const {game}=data
  while(game.tick<until&&game.winner===null){
    if(game.tick%10===0){
      const view=playerView(game,0,data.fog[0],false)
      for(const cmd of botCommands(view,0)){
        if(canTarget(game,data.fog[0],cmd,0)&&command(game,0,cmd)===null)
          recordOrder(data,0,data.replay.orders.length+1,cmd)
      }
    }
    advance(data,Math.min(until,game.tick+10))
  }
}

function reloadDuel(data){
  const {payload,format}=encodeMatch(data)
  const loaded=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(loaded)
  assert.equal(loaded.game.volley,1)
  assert.equal(loaded.replay.initial.game.volley,1)
  assert.equal(checksum(loaded.game),checksum(data.game))
  return loaded
}

for(const revision of [3,4])for(const [profile,terrainKind,difficulty,seed] of [
  ['AoC',4,'easy',42],['EE',5,'medium',42]
])test(profile+' volley island duel survives a mid-voyage save and replays to victory, shoreSites '+revision,()=>{
  const game=withRoles(createGame(2,{profile,terrainKind,mapType:'generated',difficulty,
    mapSize:0,seed,startEpoch:3,stock:'river'}),['human','computer'])
  game.shoreSites=revision
  const fog=updateVision(game),data={game,fog,version:1,seats:['seat','computer'],solo:true,replay:recordFrom(game,fog)}
  while(data.game.winner===null&&data.game.tick<1500&&!data.game.entities.some(e=>e.transport&&e.passengers.length))
    duelUntil(data,data.game.tick+10)
  assert.ok(data.game.entities.some(e=>e.transport&&e.passengers.length))
  const loaded=reloadDuel(data)
  for(const state of [data,loaded])duelUntil(state,revision===3?18000:36000)
  assert.ok([0,1].includes(data.game.winner))
  for(const seat of [0,1]){
    const actions=loaded.replay.orders.filter(o=>o.player===seat).map(o=>o.cmd.type)
    for(const action of ['board','disembark','attack'])assert.ok(actions.includes(action),action)
  }
  assert.deepEqual(loaded.replay.orders,data.replay.orders)
  assert.equal(checksum(loaded.game),checksum(data.game))
  const saved=reloadDuel(loaded)
  assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(data.game))
})

test('a lone soldier crosses to another island after reloading the pickup instead of boarding in place',()=>{
  const game=withRoles(createGame(2,{profile:'EE',terrainKind:5,mapType:'generated',
    difficulty:'hard',mapSize:0,seed:73,startEpoch:3,stock:'river'}),['computer','computer'])
  game.transport=5 // Keep the recorded pre-volley voyage and pickup timing.
  game.shoreSites=1 // Historical launches only checked one metre between vessels.
  delete game.volley // Preserve the recorded pre-volley combat timeline.
  const fog=updateVision(game),data={game,fog,replay:recordFrom(game,fog)}
  advance(data,10151)
  assert.equal(game.winner,null)
  const ferry=game.entities.find(e=>e.owner===0&&e.transport&&e.passengers.length)
  assert.ok(ferry&&!ferry.order)
  const [unit]=ferry.passengers
  const restored=JSON.parse(JSON.stringify(data))
  advance(data,10161)
  assert.equal(ferry.order.type,'move')
  const start={x:ferry.x,z:ferry.z}
  while(game.tick<10600&&game.winner===null&&ferry.passengers.length)advance(data,game.tick+1)
  assert.equal(ferry.passengers.length,0)
  assert.ok(Math.hypot(ferry.x-start.x,ferry.z-start.z)>6)
  const landed=game.entities.find(e=>e.id===unit.id)
  assert.ok(landed)
  const original=restored.game.entities.find(e=>e.id===ferry.id).passengers[0]
  assert.equal(terrainPath(game.settings,original,landed),null)
  advance(data,18000)
  advance(restored,18000)
  assert.notEqual(game.winner,null)
  assert.deepEqual(restored.replay.orders,data.replay.orders)
  assert.equal(checksum(restored.game),checksum(game))
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

test('solo save on the central islet can recover a passenger already stranded aboard',()=>{
  const game=withRoles(createGame(2,{profile:'EE',terrainKind:5,mapType:'generated',
    difficulty:'hard',mapSize:0,seed:73,startEpoch:3,stock:'river'}),['human','computer'])
  const soldier=game.entities.find(e=>e.owner===1&&e.type==='soldier')
  Object.assign(soldier,{x:6.429776085016734,z:7.1767679981706785,order:null})
  game.entities=game.entities.filter(e=>e.owner!==1)
  const ship={id:game.nextId++,type:'boat',owner:1,transport:true,passengers:[soldier],
    x:soldier.x,z:soldier.z+3.5,hp:120,maxHp:120,order:null}
  game.entities.push(ship)
  const fog=updateVision(game)
  const data={game,fog,seats:['seat','computer'],solo:true,version:1,replay:recordFrom(game,fog)}
  const {payload,format}=encodeMatch(data)
  const loaded=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(loaded)
  advance(loaded,1)
  assert.equal(loaded.replay.orders[0].cmd.type,'move')
  advance(loaded,400)
  const landed=loaded.game.entities.find(e=>e.id===soldier.id)
  assert.ok(landed)
  assert.equal(terrainPath(game.settings,soldier,landed),null)
  assert.equal(checksum(replay(loaded.replay,loaded.game.tick)),checksum(loaded.game))
})

test('a landing force can break a visible barricade protecting the last defender',()=>{
  const game=withRoles(createGame(2,{profile:'EE',terrainKind:5,mapType:'generated',
    difficulty:'easy',mapSize:0,seed:211,startEpoch:3,stock:'river'}),['computer','computer'])
  for(const e of game.entities)if(e.owner>=0)e.owner=1-e.owner
  game.transport=5 // Keep the recorded pre-volley voyage and pickup timing.
  game.shoreSites=1 // Historical launches only checked one metre between vessels.
  delete game.volley // Preserve the recorded pre-volley combat timeline.
  const fog=updateVision(game),data={game,fog,replay:recordFrom(game,fog)}
  advance(data,36000)
  assert.equal(game.winner,1)
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

test('breaching requires visible enemy cover, an idle party and no open route or shot',()=>{
  const game=createGame(2,{profile:'EE',terrainKind:5,mapType:'generated',mapSize:0,seed:211,startEpoch:5})
  const attacker=game.entities.find(e=>e.owner===1&&e.type==='soldier')
  Object.assign(attacker,{x:7.803122292025696,z:-35.0431222920257,unit:'barbarian',order:null})
  const defender={id:1001,type:'soldier',owner:0,x:11.557017308206632,z:-37.791999968103056,hp:100}
  const wall={id:1002,type:'barracks',owner:0,x:9.238795325112868,z:-38.4131656763491,hp:1500}
  const dock={id:1003,type:'dock',owner:0,x:6,z:-33.24,hp:2000}
  game.entities=[attacker,defender,wall,dock]
  const target=()=>breachTarget(game,[attacker],defender)
  assert.equal(target(),wall)
  for(const change of [{remembered:true},{planned:true},{owner:1},{hp:0}]){
    game.entities[2]={...wall,...change}
    assert.equal(target(),defender)
  }
  game.entities[2]=wall
  attacker.order={type:'attack',target:defender.id}
  assert.equal(target(),defender)
  attacker.order=null
  attacker.unit='bowman'
  assert.equal(target(),wall)
  attacker.unit='composite-bow'
  assert.equal(target(),defender)
})

for(const profile of ['EE','AoC'])for(const terrainKind of [4,5]){
  test(profile+' island '+terrainKind+' visible raid changes recruitment without diverting the dock builder',()=>{
    const game=withRoles(createGame(2,{profile,startEpoch:5,stock:'deathmatch',terrainKind,
      mapType:'generated',difficulty:'hard',mapSize:0,seed:42}),['computer','human'])
    const town=game.entities.find(e=>e.type==='town'&&e.owner===0)
    const raider=game.entities.find(e=>e.type==='soldier'&&e.owner===1)
    const unseen=playerView(game,0,updateVision(game)[0],false)
    assert.ok(!unseen.entities.some(e=>e.id===raider.id))
    assert.ok(botCommands(unseen,0).some(c=>c.type==='train'&&c.kind==='phalanx'))
    Object.assign(raider,{x:town.x+4,z:town.z,unit:'phalanx'})
    const fog=updateVision(game)
    const data={game,fog,replay:recordFrom(game,fog)}
    runComputers(data,(state,seat,cmd)=>{
      assert.equal(command(state,seat,cmd),null)
      return null
    })
    const orders=data.replay.orders.map(o=>o.cmd)
    const builder=orders.find(c=>c.type==='build'&&c.kind==='dock').ids[0]
    const workers=orders.filter(c=>c.type==='gather').flatMap(c=>c.ids)
    assert.equal(new Set(workers).size,3)
    assert.ok(!workers.includes(builder))
    assert.ok(orders.some(c=>c.type==='train'&&c.kind==='barbarian'))
    assert.ok(orders.some(c=>c.type==='attack'&&c.target===raider.id))
    step(game)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })
}


for(const [terrainKind,seed,difficulty,profile='EE'] of [
  [4,17,'medium'],[5,211,'easy'],[4,42,'easy','AoC'],[5,42,'easy'],[5,42,'medium']
])
test(profile+' island fleets clear returning ferries and replay to victory '+seed+' '+difficulty,()=>{
  const game=withRoles(createGame(2,{profile,terrainKind,mapType:'generated',
    difficulty,mapSize:0,seed,startEpoch:3,stock:'river'}),['computer','computer'])
  if(seed===211)for(const e of game.entities)if(e.owner>=0)e.owner=1-e.owner
  assert.equal(game.shoreSites,5)
  const fog=updateVision(game),data={game,fog,replay:recordFrom(game,fog)}
  let encounters=0
  while(game.tick<36000&&game.winner===null){
    advance(data,game.tick+1)
    const ships=game.entities.filter(e=>e.transport&&e.hp)
    for(const [i,a] of ships.entries())for(const b of ships.slice(i+1)){
      if(a.owner!==b.owner)continue
      const gap=Math.hypot(a.x-b.x,a.z-b.z)
      assert.ok(gap>=5.7-1e-8,'hulls at '+game.tick+' gap '+gap)
      if(gap<14)encounters++
    }
  }
  assert.ok(encounters>0)
  for(const seat of [0,1]){
    const orders=data.replay.orders.filter(o=>o.player===seat)
    assert.ok(orders.some(o=>o.cmd.type==='disembark'))
    assert.ok(orders.some(o=>o.cmd.type==='attack'))
  }
  assert.ok([0,1].includes(game.winner))
  assert.ok(data.replay.orders.some(o=>o.cmd.type==='board'))
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})
