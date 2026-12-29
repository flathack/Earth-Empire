import test from 'node:test'
import assert from 'node:assert/strict'
import { command, createGame, step } from '../src/sim.js'

const find = (g, type, owner=0) => g.entities.find(e=>e.type===type && e.owner===owner)
const run = (g,n) => { for(let i=0;i<n;i++) step(g) }
const send = (g,e,type,args={}) => command(g,e.owner,{ids:[e.id],type,...args})

test('authority and payment validation are atomic',()=>{
  const g=createGame(), worker=find(g,'villager'), town=find(g,'town')
  const before=structuredClone(g)
  for(const cmd of [
    {type:'move', ids:[worker.id,find(g,'villager',1).id],x:4,z:6},
    {type:'move', ids:[worker.id],x:Infinity,z:6},
    {type:'build',ids:[worker.id],x:0,z:0},
    {type:'train',ids:[town.id],kind:'__proto__'},
    {type:'attack',ids:[worker.id],target:town.id},
    {type:'advance',ids:[town.id]},
  ]) assert.ok(command(g,0,cmd))
  assert.deepEqual(g,before)
  g.players[0].food=49
  assert.equal(send(g,town,'train',{kind:'villager'}),'resources')
  assert.equal(g.players[0].food,49)
})

test('production, research, construction and age change are reproducible after restore',()=>{
  const g=createGame(), town=find(g,'town'), p=g.players[0]
  assert.equal(send(g,find(g,'villager'),'build',{x:-10,z:9}),null)
  assert.equal(send(g,town,'research'),null)
  assert.equal(send(g,town,'research'),'queued')
  assert.equal(send(g,town,'train',{kind:'villager'}),null)
  assert.equal(send(g,find(g,'barracks'),'train',{kind:'soldier'}),null)
  run(g,150)
  assert.equal(p.researched,true)
  assert.equal(g.entities.filter(e=>e.type==='villager').length,9)
  assert.equal(g.entities.filter(e=>e.type==='soldier').length,5)
  assert.equal(g.entities.find(e=>e.type==='barracks' && e.buildTotal).hp,1500)
  assert.equal(send(g,town,'advance'),null)
  assert.equal(p.food,20)
  assert.equal(p.wood,225)
  assert.equal(p.gold,0)
  assert.equal(p.iron,120)
  const copy=JSON.parse(JSON.stringify(g))
  run(g,270);run(copy,270)
  assert.equal(p.epoch,4)
  assert.deepEqual(copy,g)
})

test('resource harvesting conserves stock including final partial delivery',()=>{
  for(const [type,key] of Object.entries({tree:'wood',berries:'food',gold:'gold',stone:'stone',iron:'iron'})){
    const g=createGame(), worker=find(g,'villager'), source=find(g,type,-1)
    // Isolate the last available source so automatic continuation has no target.
    g.entities=g.entities.filter(e=>e.type!==type||e===source)
    source.hp=14
    const initial=g.players[0][key]
    assert.equal(send(g,worker,'gather',{target:source.id}),null)
    run(g,400)
    assert.equal(g.players[0][key],initial+14)
    assert.equal(worker.order,null)
  }
})

test('all crossings remain on land or inside ford',()=>{
  const g=createGame(), soldier=find(g,'soldier')
  for(const [x,z] of [[45,-40],[-50,50],[-20,-4],[4.9,0],[20,5],[-20,-5],[0,4],[-44,40]]){
    assert.equal(send(g,soldier,'move',{x,z}),null)
    for(let i=0;i<500 && soldier.order;i++){
      step(g)
      assert.ok(Math.abs(soldier.z)>=4 || Math.abs(soldier.x)<5)
    }
    assert.ok(Math.hypot(soldier.x-x,soldier.z-z)<0.02)
  }
})

test('eliminating final opponent ends game and freezes simulation',()=>{
  const g=createGame(), soldier=find(g,'soldier'), target=find(g,'villager',1)
  g.entities=g.entities.filter(e=>e.owner!==1 || e===target)
  assert.equal(send(g,soldier,'attack',{target:target.id}),null)
  run(g,400)
  assert.equal(g.winner,0)
  const tick=g.tick
  step(g)
  assert.equal(g.tick,tick)
  assert.equal(send(g,soldier,'move',{x:0,z:0}),'finished')
})

test('group move has deterministic slots and never crosses the river outside the ford',()=>{
  const g=createGame(), copy=structuredClone(g)
  const ids=g.entities.filter(e=>e.owner===0 && e.type==='villager').map(e=>e.id)
  const move={type:'move',ids,x:20,z:-20}
  assert.equal(command(g,0,move),null)
  assert.equal(command(copy,0,{...move,ids:ids.toReversed()}),null)
  for(let i=0;i<240;i++){
    step(g)
    for(const e of g.entities) assert.ok(e.type==='fish'?Math.abs(e.x)>=6&&e.z===0:Math.abs(e.x)<5 || Math.abs(e.z)>=4)
  }
  run(copy,240)
  assert.deepEqual(copy,g)
  const units=g.entities.filter(e=>ids.includes(e.id))
  assert.ok(units.every(e=>!e.order))
  assert.equal(new Set(units.map(e=>[e.x,e.z].join(','))).size,ids.length)
})

test('construction can resume with additional workers and does not charge twice',()=>{
  const g=createGame(), workers=g.entities.filter(e=>e.owner===0 && e.type==='villager')
  const ids=workers.map(e=>e.id)
  send(g,workers[0],'build',{x:-10,z:9})
  const site=g.entities.at(-1), wood=g.players[0].wood
  run(g,20)
  assert.equal(command(g,0,{ids,type:'move',x:0,z:0}),null)
  const remaining=site.buildLeft
  run(g,5)
  assert.equal(site.buildLeft,remaining)
  assert.equal(command(g,0,{ids,type:'build',target:site.id}),null)
  run(g,50)
  assert.equal(site.buildLeft,0)
  assert.equal(site.hp,site.maxHp)
  assert.equal(g.players[0].wood,wood)
})

test('eight starting economies remain deterministic and located on the map',()=>{
  const g=createGame(8)
  for(const e of g.entities) assert.ok(Math.abs(e.x)<=50 && Math.abs(e.z)<=50 && (e.type==='fish'?e.z===0:Math.abs(e.z)>=4))
  const runs=Array.from({length:3},()=>{
    const match=createGame(8)
    for(let i=0;i<8;i++){
      const worker=find(match,'villager',i)
      send(match,worker,'gather',{target:find(match,'tree',-1).id})
    }
    run(match,500)
    return JSON.stringify(match)
  })
  assert.equal(new Set(runs).size,1)
})

test('paths clear buildings, reroute around new foundations and survive a save',()=>{
  const g=createGame(), worker=find(g,'villager'), soldier=find(g,'soldier')
  Object.assign(soldier,{x:-23,z:16})
  send(g,soldier,'move',{x:10,z:16})
  run(g,6)
  assert.equal(send(g,worker,'build',{x:4,z:16}),null)
  const copy=JSON.parse(JSON.stringify(g))
  for(let i=0;i<140;i++){
    step(g)
    for(const e of g.entities.filter(e=>e.queue)) {
      const r=e.type==='town'?3:2
      assert.ok(Math.hypot(soldier.x-e.x,soldier.z-e.z)>=r+0.35)
    }
  }
  run(copy,140)
  assert.deepEqual(copy,g)
  assert.equal(soldier.order,null)
  assert.ok(Math.hypot(soldier.x-10,soldier.z-16)<0.02)
})

test('builders leave footprint, an occupied enemy site rejects placement before payment',()=>{
  const g=createGame(), worker=find(g,'villager')
  assert.equal(send(g,worker,'build',{x:-10,z:9}),null)
  for(const e of g.entities.filter(e=>e.order!==undefined)) {
    assert.ok(Math.hypot(e.x+10,e.z-9)>=2.35)
  }
  const saved=g.players[0].wood
  assert.equal(send(g,worker,'build',{x:10,z:-9}),'occupied')
  assert.equal(g.players[0].wood,saved)
})

test('a shared exhausted source sends every worker with a partial load home exactly once',()=>{
  const g=createGame(), source=find(g,'gold',-1)
  const workers=g.entities.filter(e=>e.type==='villager' && e.owner===0).slice(0,2)
  for (const [i,e] of workers.entries()) Object.assign(e,{x:source.x+1,z:source.z+i})
  source.hp=9
  const stock=g.players[0].gold
  command(g,0,{type:'gather',target:source.id,ids:workers.map(e=>e.id)})
  run(g,10)
  assert.ok(!g.entities.includes(source))
  assert.equal(g.players[0].gold,stock)
  assert.deepEqual(workers.map(e=>e.load),[5,4])
  run(g,150)
  assert.equal(g.players[0].gold,stock+9)
  assert.ok(workers.every(e=>!e.load && !e.order))
})

test('eight queued soldiers occupy distinct clear positions and blocked exits wait',()=>{
  const g=createGame(), b=find(g,'barracks')
  const before=g.nextId
  for(let i=0;i<8;i++) assert.equal(send(g,b,'train',{kind:'soldier'}),null)
  run(g,8*64)
  const recruits=g.entities.filter(e=>e.id>=before)
  assert.equal(recruits.length,8)
  for(const recruit of recruits) for(const other of g.entities){
    if(recruit===other) continue
    const radius=other.type==='town'?3:other.type==='barracks'?2:other.owner<0?0.8:0.35
    assert.ok(Math.hypot(recruit.x-other.x,recruit.z-other.z)>=radius+0.35)
  }
  const old=g.nextId
  for(let i=0;i<24;i++) {
    g.entities.push({...recruits[0],id:g.nextId++,x:b.x+2.6*Math.cos(i*Math.PI/12),z:b.z+2.6*Math.sin(i*Math.PI/12)})
  }
  assert.equal(send(g,b,'train',{kind:'soldier'}),null)
  run(g,100)
  assert.equal(b.queue[0].left,1)
  g.entities=g.entities.filter(e=>e.id<old)
  step(g)
  assert.equal(b.queue.length,0)
  assert.equal(g.entities.filter(e=>e.id>=old).length,1)
})
