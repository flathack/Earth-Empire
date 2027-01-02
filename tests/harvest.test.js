import {replaceDepleted} from '../src/harvest.js'
import {nearestDepot} from '../src/civic.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {checkSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'

function field(){
  const game=createGame()
  const [town,,worker]=game.entities
  const tree=game.entities.find(e=>e.type==='tree')
  const gold=game.entities.find(e=>e.type==='gold')
  const rival=game.entities.find(e=>e.owner===1&&e.type==='town')
  const attacker=game.entities.find(e=>e.owner===1&&e.type==='soldier')
  // Only one source of each type, so depletion cannot chain to a neighbour.
  game.entities=[town,worker,tree,gold,rival]
  Object.assign(town,{x:0,z:20})
  Object.assign(worker,{x:0,z:28})
  Object.assign(tree,{x:1,z:28})
  Object.assign(gold,{x:4,z:28,hp:7})
  return {game,town,worker,tree,gold,attacker}
}

function start(game){
  const fog=updateVision(game)
  return {version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
}

function gather(data,source,...workers){
  const cmd={type:'gather',target:source.id,ids:workers.map(w=>w.id)}
  assert.equal(command(data.game,0,cmd),null)
  recordOrder(data,0,data.replay.orders.length+1,cmd)
}

function run(game,n){
  for(let i=0;i<n;i++)step(game)
}

// Save while cargo is in transit, then compare both continuations and the
// full recording. Keep the original in memory to allow direct object checks.
function compare(data,n){
  data.fog=updateVision(data.game,data.fog)
  const loaded=JSON.parse(JSON.stringify(data))
  checkSave(loaded)
  run(loaded.game,n)
  run(data.game,n)
  assert.equal(checksum(loaded.game),checksum(data.game))
  assert.equal(checksum(replay(loaded.replay,loaded.game.tick)),checksum(data.game))
}

test('switching a half-loaded woodcutter to gold delivers wood before touching the mine',()=>{
  const {game,worker,tree,gold}=field()
  const {wood,gold:stock}=game.players[0]
  const data=start(game)
  gather(data,tree,worker)
  run(game,10)
  assert.equal(worker.load,5)
  gather(data,gold,worker)
  step(game)
  assert.equal(worker.load,5)
  const copy=JSON.parse(JSON.stringify(game))
  while(game.players[0].wood===wood&&game.tick<80){
    step(copy)
    step(game)
    assert.equal(gold.hp,7)
  }
  assert.equal(checksum(game),checksum(copy))
  assert.equal(game.players[0].wood,wood+5)
  assert.equal(worker.load,0)
  compare(data,120)
  assert.equal(game.players[0].gold,stock+7)
  assert.equal(game.players[0].wood,wood+5)
  assert.ok(!worker.order&&!worker.load)
})

for(const legacy of [false,true])test('reissued gather with a full load, legacy='+legacy,()=>{
  const {game,worker,tree}=field()
  if(legacy)delete game.harvest
  const data=start(game),stock=game.players[0].wood,initial=tree.hp
  gather(data,tree,worker)
  run(game,20)
  assert.equal(worker.load,10)
  gather(data,tree,worker)
  run(game,2)
  const load=legacy?11:10
  assert.equal(worker.load,load)
  assert.equal(tree.hp,initial-load)
  compare(data,15)
  assert.equal(game.players[0].wood,stock+load)
})

test('six competing miners conserve the last seven gold across a mid-return reload',()=>{
  const {game,worker,gold}=field()
  const crew=[worker]
  while(crew.length<6)crew.push({...worker,id:game.nextId++})
  game.entities.push(...crew.slice(1))
  for(const [i,w] of crew.entries()){
    const angle=i*Math.PI/3
    Object.assign(w,{x:gold.x+Math.cos(angle),z:gold.z+Math.sin(angle)})
  }
  const data=start(game),stock=game.players[0].gold
  gather(data,gold,...crew)
  run(game,4)
  assert.ok(!game.entities.includes(gold))
  assert.deepEqual(crew.map(w=>w.load),[2,1,1,1,1,1])
  compare(data,90)
  assert.equal(game.players[0].gold,stock+7)
  assert.ok(crew.every(w=>!w.load&&!w.order))
})

for(const backup of [false,true])test('blocked depot preserves cargo, alternate depot='+backup,()=>{
  const {game,town,worker,tree}=field()
  const stock=game.players[0].wood
  // Eight houses fit around the town but leave no crossing for a villager.
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4
    game.entities.push({...town,id:game.nextId++,type:'house',x:5*Math.sin(angle),z:20+5*Math.cos(angle)})
  }
  if(backup)game.entities.push({...town,id:game.nextId++,x:18})
  tree.hp=10
  const data=start(game)
  gather(data,tree,worker)
  run(game,21)
  assert.equal(worker.load,10)
  assert.equal(game.players[0].wood,stock)
  compare(data,110)
  assert.equal(game.players[0].wood,stock+(backup?10:0))
  assert.equal(worker.load,backup?0:10)
  assert.ok(!worker.order)
})

test('depot destroyed during return redirects the last load across a save boundary',()=>{
  const {game,town,worker,tree,attacker}=field()
  const stock=game.players[0].wood
  const alternate={...town,id:game.nextId++,x:18}
  tree.hp=10
  town.hp=1
  Object.assign(attacker,{x:3.5,z:20,cooldown:22,order:{type:'attack',target:town.id}})
  game.entities.push(alternate,attacker)
  const data=start(game)
  gather(data,tree,worker)
  run(game,21)
  assert.ok(town.hp&&worker.order.returning&&worker.z<28)
  compare(data,100)
  assert.ok(!game.entities.includes(town))
  assert.ok(Math.hypot(worker.x-alternate.x,worker.z-alternate.z)<=3.401)
  assert.equal(game.players[0].wood,stock+10)
  assert.ok(!worker.order&&!worker.load)
})

for(const legacy of [true,false])test('depleted woodcutters continue at visible neighbours only, legacy='+legacy,()=>{
  const {game,worker,tree}=field()
  if(legacy)delete game.harvest
  tree.hp=3
  const nearby={...tree,id:game.nextId++,x:4,hp:6}
  const tied={...tree,id:game.nextId++,x:-2,hp:5}
  const hidden={...tree,id:game.nextId++,x:30,hp:123}
  game.entities.push(tied,nearby,hidden)
  const data=start(game),stock=game.players[0].wood
  gather(data,tree,worker)
  run(game,6)
  assert.equal(worker.load,3)
  assert.equal(worker.order.target,legacy?tree.id:nearby.id)
  assert.equal(nearby.hp,6)
  compare(data,230)
  assert.equal(game.players[0].wood,stock+(legacy?3:14))
  assert.equal(hidden.hp,123)
  assert.ok(!worker.order&&!worker.load)
})

test('an unseen tree within the search radius does not receive an automatic order',()=>{
  const {game,worker,tree}=field()
  tree.hp=1
  game.entities.push({...tree,id:game.nextId++,x:13,hp:100})
  const data=start(game)
  gather(data,tree,worker)
  run(game,2)
  assert.equal(worker.order.target,tree.id)
  compare(data,80)
  assert.equal(worker.order,null)
})

test('saved harvest rules must match the replay and be supported',()=>{
  const {game}=field()
  const data=start(game)
  checkSave(data)
  delete data.replay.initial.game.harvest
  assert.throws(()=>checkSave(data),/Simulationsversion/)
  data.replay.initial.game.harvest=game.harvest=3
  assert.throws(()=>checkSave(data),/Simulationsversion/)
})

test('automatic continuation skips a full mine and reserves the sixth free place',()=>{
  const {game,gold,worker}=field()
  Object.assign(worker,{x:gold.x+1,z:gold.z})
  gold.hp=1
  const full={...gold,id:game.nextId++,x:7,hp:500}
  const available={...gold,id:game.nextId++,x:10,hp:500}
  game.entities.push(full,available)
  for(const [mine,n] of [[full,6],[available,5]])for(let i=0;i<n;i++){
    game.entities.push({...worker,id:game.nextId++,x:mine.x,z:mine.z+1,
      order:{type:'gather',target:mine.id}})
  }
  const data=start(game)
  gather(data,gold,worker)
  run(game,2)
  assert.equal(worker.order.target,available.id)
  assert.equal(worker.order.returning,true)
  compare(data,65)
  for(const mine of [full,available]){
    assert.equal(game.entities.filter(e=>e.order?.target===mine.id).length,6)
  }
})

for(const type of ['berries','carcass'])test(type+' retains partial work when wild food research completes',()=>{
  const {game,town,worker,tree}=field()
  Object.assign(tree,{type,born:0})
  const data=start(game)
  const cmd={type:'research',ids:[town.id],kind:'flintTools'}
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  run(game,48)
  gather(data,tree,worker)
  step(game)
  assert.equal(worker.order.effort,1000)
  step(game)
  assert.equal(worker.load,1)
  assert.equal(worker.order.effort,300)
  run(game,15)
  assert.equal(worker.load,10)
  assert.equal(worker.order.returning,true)
  compare(data,30)
})

test('depot ties keep world order while source ties use IDs and retry blocked routes',()=>{
  const {game,town,worker,tree}=field()
  const second={...town,id:game.nextId++,x:0,z:36}
  game.entities.unshift(second)
  assert.equal(nearestDepot(game,worker),second)
  assert.equal(nearestDepot(game,worker,new Set([second.id])),town)
  const first={...tree,id:game.nextId++,x:3.125}
  const other={...tree,id:game.nextId++,x:-1.125}
  game.entities.push(other,first)
  tree.hp=0
  worker.order={type:'gather',target:tree.id}
  const attempts=[]
  replaceDepleted(game,new Map(game.entities.map(e=>[e.id,e])),(_,site)=>{
    attempts.push(site.id)
    return site===other
  })
  assert.deepEqual(attempts,[first.id,other.id])
  assert.equal(worker.order.target,other.id)
})

test('reference tempo needs three work ticks per unboosted resource unit',()=>{
  const game=createGame(2,{profile:'AoC',startEpoch:1,mapType:'river'})
  game.footPace=3
  const worker=game.entities.find(e=>e.owner===0&&e.type==='villager')
  const tree=game.entities.find(e=>e.type==='tree')
  Object.assign(worker,{x:tree.x+1,z:tree.z})
  assert.equal(command(game,0,{type:'gather',target:tree.id,ids:[worker.id]}),null)
  const loads=[]
  for(let i=0;i<30;i++){
    step(game)
    loads.push(worker.load??0)
  }
  assert.equal(loads.indexOf(1),2)
  assert.equal(loads.indexOf(10),29)
})

for(const [type,resource] of [['tree','wood'],['berries','food']]){
  test(type+' disappears after the last harvest and delivers exactly the remaining stock',()=>{
    const {game,worker,tree}=field()
    Object.assign(tree,{type,hp:3})
    const before=game.players[0][resource]
    gather(start(game),tree,worker)
    run(game,120)
    assert.ok(!game.entities.some(e=>e.id===tree.id))
    assert.equal(game.players[0][resource],before+3)
    assert.ok(!worker.order&&!worker.load)
  })
}
