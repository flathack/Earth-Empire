import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {construct,repair,repairQuote,schedule,removeSite} from '../src/construction.js'
import {canTarget,playerView,updateVision} from '../src/visibility.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {refund} from '../web/construction.js'

const tick=(g,n)=>{for(let i=0;i<n;i++)step(g)}
const order=(g,unit,type,options={})=>command(g,unit.owner,{type,ids:[unit.id],...options})
const at=(g,unit,x,z,append=false)=>order(g,unit,'build',{x,z,append})

test('invisible foundations neither scout nor prevent a rival starting construction first',()=>{
  const g=createGame(),[, ,worker]=g.entities
  const rival=g.entities.find(e=>e.owner===1&&e.type==='villager')
  Object.assign(rival,{x:20,z:15})
  const initial=updateVision(g)
  assert.equal(at(g,worker,20,12.5),null)
  const hidden=g.entities.at(-1),fog=updateVision(g,initial)
  assert.equal(fog[0].vision,initial[0].vision)
  assert.ok(!fog[1].known.some(e=>e.id===hidden.id))
  assert.ok(!playerView(g,1,fog[1]).entities.some(e=>e.id===hidden.id))
  assert.equal(canTarget(g,fog[1],{type:'attack',target:hidden.id}),false)
  assert.equal(order(g,rival,'attack',{target:hidden.id}),'target')
  assert.equal(at(g,rival,20,12.5),null)
  const winning=g.entities.at(-1)
  tick(g,2)
  assert.equal(g.players[0].wood,550)
  assert.equal(g.players[1].wood,325)
  assert.equal(worker.order,null)
  assert.ok(!g.entities.includes(hidden))
  assert.ok(!winning.planned&&winning.hp>1)
  Object.assign(worker,{x:25,z:14})
  assert.ok(playerView(g,0,updateVision(g)[0]).entities.some(e=>e.id===winning.id))
})

test('abandon refunds once, releases workers immediately, and cannot delete completed buildings',()=>{
  const g=createGame(),[,b,a]=g.entities
  const other=g.entities.find(e=>e.owner===1&&e.type==='villager')
  assert.equal(at(g,a,22,18),null)
  const plan=g.entities.at(-1)
  assert.equal(command(g,other.owner,{type:'abandon',ids:[plan.id]}),'ownership')
  assert.equal(order(g,plan,'abandon'),null)
  assert.equal(g.players[0].wood,550)
  assert.equal(order(g,plan,'abandon'),'ownership')
  assert.equal(order(g,b,'abandon'),'site')
  assert.equal(a.order,null)
  assert.equal(at(g,a,-10,9),null)
  const site=g.entities.at(-1)
  tick(g,25)
  const amount=refund(site)
  assert.ok(amount>0&&amount<225)
  assert.equal(order(g,site,'abandon'),null)
  assert.equal(g.players[0].wood,325+amount)
  assert.equal(a.order,null)
})

test('Shift appends while a normal order interrupts, then workers resume and replay in the same order',()=>{
  const game=createGame(2,{stock:'deathmatch'}),worker=game.entities[2]
  const data={game,replay:recordFrom(game,updateVision(game))}
  const add=(x,append)=>{
    const cmd={type:'build',ids:[worker.id],x,z:10,append}
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,0,cmd)
    return game.entities.at(-1)
  }
  const first=add(-17,false),last=add(-25,true),priority=add(-32,false)
  assert.equal(worker.order.target,priority.id)
  assert.deepEqual(worker.order.pending,[first.id,last.id])
  const finished=[]
  for(let i=0;i<650&&worker.order;i++){
    step(game)
    for(const e of [first,last,priority])if(!e.buildLeft&&!finished.includes(e.id))finished.push(e.id)
  }
  assert.deepEqual(finished,[priority.id,first.id,last.id])
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

test('per-worker construction rates match both editions and correct an early change of crew',()=>{
  for(const [maxHp,buildTotal,amounts] of [[1500,90,[34,23,19,17]],[1250,90,[28,19,16,14]],[2000,60,[67,45,38,34]],[2000,90,[45,30,25,23]],[100,60,[4,3,2,2]]]){
    for(const [index,amount] of amounts.entries()){
      const site={maxHp,buildTotal,hp:1},crew=Array.from({length:index+1},()=>({order:{}}))
      construct(site,crew)
      assert.equal(site.hp,1)
      construct(site,crew)
      assert.equal(site.hp,1+crew.length*amount)
    }
  }
  const site={maxHp:1500,buildTotal:90,hp:1},crew=[{order:{}}]
  const cycle=()=>{construct(site,crew);construct(site,crew)}
  cycle()
  assert.equal(site.hp,35)
  crew.push({order:{}})
  cycle()
  assert.equal(site.hp,35+12+23)
  cycle()
  assert.equal(site.hp,35+12+23+46)
})

test('repair checks material before work, keeps charges per worker and caps restored HP',()=>{
  for(const [max,wood,hp,required,charge] of [
    [100,50,1,0,0],[1250,225,13,2,2],[1500,225,15,2,2],[2000,125,20,1,1],
    [2000,100,20,1,0],[4000,100,40,1,0],[5000,100,50,1,0]
  ])assert.deepEqual(repairQuote(max,100,1,wood),{hp,required,charge})
  const g=createGame(),[town,site,a,b]=g.entities
  const fix=()=>command(g,0,{type:'repair',ids:[a.id,b.id],target:site.id})
  assert.equal(fix(),'site')
  site.hp=1400
  for(const worker of [a,b])Object.assign(worker,{x:site.x+2.6,z:site.z})
  assert.equal(fix(),null)
  tick(g,2)
  assert.equal(g.players[0].wood,548)
  assert.equal(site.hp,1424)
  g.players[0].wood=0
  tick(g,2)
  assert.equal(site.hp,1424)
  assert.ok(!a.order&&!b.order)
  g.players[0].wood=50
  assert.equal(fix(),null)
  tick(g,10)
  assert.equal(site.hp,1500)
  assert.ok(!a.order&&!b.order)
  town.hp=100
  assert.equal(order(g,g.entities[6],'repair',{target:town.id}),'villager')
  assert.equal(order(g,a,'repair',{target:b.id}),'site')
  assert.equal(order(g,g.entities.find(e=>e.owner===1&&e.type==='villager'),'repair',{target:town.id}),'site')
})

test('active repairs and unfinished structures retain their progress and damage across reloads',()=>{
  const game=createGame(),[,site,a,b]=game.entities
  site.hp=600
  const data={game,replay:recordFrom(game,updateVision(game))}
  const issue=cmd=>{
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,0,cmd)
  }
  issue({type:'repair',ids:[a.id],target:site.id})
  issue({type:'build',ids:[b.id],x:-16,z:9})
  tick(game,37)
  assert.ok(site.hp>600&&site.hp<1500)
  assert.ok(game.entities.at(-1).buildLeft>0)
  const copy=JSON.parse(JSON.stringify(game))
  tick(game,80)
  tick(copy,80)
  assert.equal(checksum(game),checksum(copy))
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  const damaged=createGame()
  at(damaged,damaged.entities[2],-10,9)
  tick(damaged,40)
  const frame=damaged.entities.at(-1)
  frame.hp-=100
  tick(damaged,80)
  assert.equal(frame.hp,1400)
})

test('queued site destruction and abandonment skip invalid targets without a second charge',()=>{
  const g=createGame(2,{stock:'deathmatch'}),a=g.entities[2]
  at(g,a,-15,8)
  const first=g.entities.at(-1)
  at(g,a,-21,8,true)
  const middle=g.entities.at(-1)
  at(g,a,-27,8,true)
  const end=g.entities.at(-1)
  assert.equal(order(g,middle,'abandon'),null)
  assert.deepEqual(a.order.pending,[end.id])
  first.hp=0
  tick(g,210)
  assert.equal(end.hp,1500)
  assert.equal(g.players[0].wood,15000-450)
})

test('crews sharing one approach spread at walking speed without changing older replays',()=>{
  for(const action of ['build','repair'])for(const version of [1,2]){
    const game=createGame()
    game.construction=version
    const crew=game.entities.filter(e=>e.owner===0&&e.type==='villager')
    const ids=crew.map(e=>e.id)
    for(const worker of crew)Object.assign(worker,{x:-12,z:10})
    assert.equal(command(game,0,{type:'build',kind:'house',ids,x:-17,z:10}),null)
    const site=game.entities.at(-1)
    if(action==='repair'){
      delete site.planned
      site.buildLeft=0
      site.hp=150
      assert.equal(command(game,0,{type:'repair',ids,target:site.id}),null)
    }
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
    const data=recordFrom(game,updateVision(game))
    for(let i=0;i<120&&crew.some(w=>w.order);i++){
      const before=structuredClone(crew)
      step(game)
      for(const [j,w] of crew.entries()){
        assert.ok(distance(w,before[j])<=.360001)
        assert.ok(distance(w,site)>=2)
      }
    }
    assert.equal(site.hp,500)
    for(const [j,w] of crew.entries())for(const other of crew.slice(j+1)){
      if(version===1)assert.equal(distance(w,other),0)
      else assert.ok(distance(w,other)>=.76)
    }
    assert.equal(checksum(replay(data,game.tick)),checksum(game))
  }
})

test('Rust crew rules handle farm handoff, metallurgy repair and pending queue edits',()=>{
  const farm={id:77,type:'farm',hp:98,maxHp:100,buildTotal:60,completedHp:98,buildLeft:2,metalShift:5}
  const crew=[
    {order:{type:'build',target:77,elapsed:1,first:null,pending:[88,99]}},
    {order:{type:'build',target:77,elapsed:1,first:null}},
    {order:{type:'build',target:77,elapsed:0}}
  ]
  construct(farm,crew)
  assert.equal(farm.hp,100)
  assert.equal(farm.buildLeft,0)
  assert.equal('completedHp' in farm,false)
  assert.equal('metalShift' in farm,false)
  assert.deepEqual(crew[0].order,{type:'build',target:88,pending:[99]})
  assert.deepEqual(crew[1].order,{type:'gather',target:77})
  assert.equal(crew[2].order,null)

  // Scythian metallurgy covers iron repair cost from gold stock and cancels on shortfall.
  const wonder={type:'ishtar',hp:3450,maxHp:3500}
  const player={food:0,wood:10,stone:10,gold:10,iron:0,metallurgy:1}
  const cost={wood:500,stone:500,iron:500}
  const repairers=[{hp:65,order:{type:'repair',elapsed:1}},{hp:65,order:{type:'repair',elapsed:0}}]
  repair(wonder,repairers,player,cost)
  assert.equal(wonder.hp,3477)
  assert.deepEqual({wood:player.wood,stone:player.stone,gold:player.gold,iron:player.iron},{wood:7,stone:7,gold:7,iron:0})
  assert.equal(repairers[0].order.elapsed,0)
  assert.equal(repairers[1].order.elapsed,1)
  player.gold=2
  repair(wonder,[{hp:65,order:{type:'repair',elapsed:1}}],player,cost)
  assert.equal(wonder.hp,3477)
  assert.equal(player.gold,2)

  // Re-scheduling deduplicates without dropping other targets; removing a pending site keeps work timers.
  const worker={order:null}
  schedule(worker,10,false)
  schedule(worker,20,true)
  schedule(worker,30,true)
  schedule(worker,20,false)
  assert.deepEqual(worker.order,{type:'build',target:20,pending:[10,30]})
  worker.order.elapsed=1
  worker.order.first=34
  const stubSite={id:10,owner:0,type:'barracks',hp:1,buildLeft:0}
  const stubGame={players:[{wood:0}],entities:[stubSite,worker],forts:4}
  removeSite(stubGame,stubSite)
  assert.deepEqual(worker.order,{type:'build',target:20,elapsed:1,first:34,pending:[30]})
})
