import {moraleFor,moraleZones} from '../web/morale.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {deposit,nearestDepot,populate} from '../src/civic.js'
import {population} from '../web/population.js'
import {updateVision,playerView} from '../src/visibility.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'

function tick(game,n){for(let i=0;i<n;i++)step(game)}
function send(game,e,type,args={}){
  return command(game,0,{ids:[e.id],type,...args})
}

for(const profile of ['EE','AoC'])test(profile+' civic chain consumes workers, preserves queues and replays',()=>{
  const game=createGame(2,{profile,startEpoch:1,stock:'deathmatch'})
  const [base,,worker]=game.entities
  const data={game,replay:recordFrom(game,updateVision(game))}
  function act(e,type,args={}){
    const cmd={ids:[e.id],type,...args}
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,0,cmd)
  }
  act(worker,'build',{kind:'settlement',x:-17,z:9})
  const site=game.entities.at(-1),id=site.id
  assert.equal(site.buildLeft,90)
  assert.equal(game.players[0].wood,14900)
  assert.equal(send(game,worker,'populate',{target:id}),'site')
  tick(game,160)
  assert.equal(site.hp,2000)
  assert.equal(send(game,site,'train',{kind:'villager'}),'site')
  for(let n=1;n<=15;n++){
    const current=game.entities.find(e=>e.type==='villager'&&e.owner===0)
    if(!current){
      act(base,'train',{kind:'villager'})
      tick(game,56)
    }
    const recruit=current??game.entities.at(-1)
    if(n===15){
      act(site,'rally',{x:-25,z:14})
      act(site,'train',{kind:'villager'})
    }
    const before=population(game,0).active
    act(recruit,'populate',{target:id})
    for(let i=0;i<100&&recruit.hp;i++)step(game)
    assert.equal(site.staff,n)
    assert.equal(site.type,n<5?'settlement':n<15?'town':'capital')
    assert.equal(site.hp,n<5?2000:n<15?4000:5000)
    assert.equal(population(game,0).active,before-1)
  }
  assert.equal(site.id,id)
  assert.equal(site.queue.length,1)
  tick(game,56)
  assert.equal(game.entities.at(-1).order?.type,'move')
  act(site,'train',{kind:'villager'})
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

test('only eligible nearby deliveries receive the tiered yield, including the radius boundary',()=>{
  for(const [staff,amount] of [[0,10],[1,10],[2,11],[5,12],[10,14],[15,15],[50,20]]){
    const type=staff<5?'settlement':staff<15?'town':'capital'
    for(const resource of ['gold','iron','stone','wood']){
      const player={[resource]:0},source={id:1,x:4,z:2,type:resource==='wood'?'tree':resource}
      const load={resource,load:10,source:1},site={type,staff,x:0,z:0}
      deposit(player,load,site,source)
      assert.equal(player[resource],resource==='wood'?10:amount)
      source.z=2.1
      deposit(player,load,site,source)
      assert.equal(player[resource],resource==='wood'?20:amount+10)
    }
  }
})

test('granary cannot take more than eight workers or another farm’s bonus',()=>{
  const game=createGame(),[, ,a,b]=game.entities
  assert.equal(send(game,a,'build',{kind:'granary',x:-17,z:9}),null)
  tick(game,130)
  const site=game.entities.at(-1)
  site.staff=7
  assert.equal(command(game,0,{type:'populate',target:site.id,ids:[a.id,b.id]}),null)
  tick(game,110)
  assert.equal(site.staff,8)
  assert.equal(population(game,0).active,5)
  assert.equal(send(game,a.hp?a:b,'populate',{target:site.id}),'staffFull')
  const player={food:0},load={resource:'food',source:55,load:10}
  const farm={type:'farm',x:site.x+4,z:site.z,id:55,granary:site.id}
  deposit(player,load,site,farm)
  assert.equal(player.food,12)
  deposit(player,load,site,{...farm,granary:0})
  assert.equal(player.food,22)
})

test('nearest depot excludes unfinished and enemy buildings, and private staffing stays hidden',()=>{
  const game=createGame(),[base,,worker]=game.entities
  assert.equal(send(game,worker,'build',{kind:'settlement',x:-17,z:9}),null)
  const site=game.entities.at(-1)
  assert.equal(nearestDepot(game,{owner:0,x:-17,z:9}),base)
  tick(game,160)
  assert.equal(nearestDepot(game,worker),site)
  const enemy=game.entities.find(e=>e.owner===1&&e.type==='villager')
  Object.assign(enemy,{x:site.x,z:site.z})
  assert.equal(command(game,1,{ids:[enemy.id],type:'populate',target:site.id}),'site')
  const seen=playerView(game,1,updateVision(game)[1]).entities.find(e=>e.id===site.id)
  assert.ok(seen&&seen.staff===undefined)
})

test('two actual settlers improve nearby gold deliveries at the exact distance limit',()=>{
  const game=createGame(),[, ,a,b,miner]=game.entities
  const mine=game.entities.find(e=>e.type==='gold')
  assert.equal(send(game,a,'build',{kind:'settlement',x:mine.x+4,z:mine.z-2}),null)
  tick(game,210)
  const site=game.entities.at(-1)
  assert.equal(command(game,0,{type:'populate',target:site.id,ids:[a.id,b.id]}),null)
  tick(game,140)
  assert.equal(site.staff,2)
  const before=game.players[0].gold
  assert.equal(send(game,miner,'gather',{target:mine.id}),null)
  for(let i=0;i<800&&game.players[0].gold===before;i++)step(game)
  assert.equal(game.players[0].gold-before,11)
  assert.equal(mine.maxHp-mine.hp,10)
})

test('second town cannot duplicate a pending age change or research',()=>{
  const game=createGame(2,{stock:'deathmatch'})
  const [base,barracks]=game.entities
  const add=entity=>game.entities.push({...entity,id:game.nextId++,queue:[]})
  add(barracks)
  add({...base,type:'capital',staff:15})
  const capital=game.entities.at(-1)
  assert.equal(send(game,capital,'research',{kind:'research'}),null)
  assert.equal(send(game,base,'research',{kind:'research'}),'queued')
  assert.equal(send(game,base,'advance'),null)
  assert.equal(send(game,capital,'advance'),'queued')
  tick(game,600)
  assert.equal(game.players[0].epoch,4)
})

test('staff thresholds change mineral deliveries and the nearby morale cap in the same tick',()=>{
  const game=createGame()
  const [site,,worker]=game.entities
  Object.assign(site,{type:'settlement',staff:0,hp:2000,maxHp:2000})
  const houses=[[-6,-6],[6,-6],[-6,6],[6,6]].map(([dx,dz])=>({
    type:'house',x:site.x+dx,z:site.z+dz,hp:500,owner:site.owner
  }))
  const ore={id:1000,x:site.x+4,z:site.z+2,type:'gold'}
  const carrier={source:ore.id,resource:'gold',load:100}
  const before=()=>{
    const player={gold:0}
    deposit(player,carrier,site,ore)
    const zones=moraleZones([site,...houses])
    const morale=moraleFor(zones,worker)
    return [site.type,site.staff,player.gold,morale]
  }
  assert.deepEqual(before(),['settlement',0,100,0])
  for(let n=1;n<=15;n++){
    const entrant={...worker}
    populate(entrant,site,game.players[0])
    assert.equal(entrant.hp,0)
    if(n===4)assert.deepEqual(before(),['settlement',4,120,0])
    if(n===5)assert.deepEqual(before(),['town',5,125,2])
    if(n===14)assert.deepEqual(before(),['town',14,148,2])
  }
  assert.deepEqual(before(),['capital',15,150,4])
})

test('continental staffing bonuses reach nearby mines and all linked fields from revision 5',()=>{
  for(const [type,staff,resource,reach] of [
    ['settlement',4,'iron',Math.sqrt(20)+3],['town',5,'stone',Math.sqrt(20)+3],
    ['capital',15,'gold',Math.sqrt(20)+3],['granary',8,'food',10.35]
  ]){
    const site={id:1,type,staff,x:0,z:0,housing:2}
    const source={id:2,type:type==='granary'?'farm':resource,x:reach,z:0,granary:1}
    const worker={resource,load:100,source:2}
    const amount=(revision,from)=>{
      const player={[resource]:0}
      deposit(player,worker,site,from,revision)
      return player[resource]
    }
    assert.ok(amount(5,source)>100)
    assert.equal(amount(4,source),100)
    assert.equal(amount(5,{...source,x:reach+.001}),100)
    assert.equal(amount(5,{...source,id:3}),100)
    if(type==='granary')assert.equal(amount(5,{...source,granary:2}),100)
  }
})

test('staffed granary credits exactly its own field up to the new outer limit',()=>{
  const worker={resource:'food',source:10,load:100}
  const store={id:9,type:'granary',x:0,z:0,staff:8,housing:2}
  const food=(housing,x,granary=9)=>{
    const player={food:0}
    deposit(player,worker,store,{id:10,type:'farm',granary,x,z:0},housing)
    return player.food
  }
  assert.equal(food(6,13.5),124)
  assert.equal(food(6,13.501),100)
  assert.equal(food(6,12.5,8),100)
  assert.equal(food(5,12.5),100)
})
