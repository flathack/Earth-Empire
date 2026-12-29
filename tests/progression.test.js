import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,step,command} from '../src/sim.js'
import {advancement,epochs} from '../web/epochs.js'
import {technologies,harvestCost} from '../web/research.js'
const tick=(g,n)=>{for(let i=0;i<n;i++)step(g)}
const find=(g,type)=>g.entities.find(e=>e.type===type&&e.owner===0)
const order=(g,unit,type,options={})=>command(g,0,{type,ids:[unit.id],...options})
const build=(g,x,z,kind='barracks')=>{
  const worker=find(g,'villager')
  assert.equal(order(g,worker,'build',{kind,x,z}),null)
  const site=g.entities.at(-1)
  for(let i=0;i<800&&site.buildLeft;i++)step(g)
  assert.equal(site.buildLeft,0,'unfinished '+kind+' at '+x+','+z)
  return site
}

for(const profile of ['EE','AoC'])test(profile+' plays every transition in sequence with real construction and exact charges',()=>{
  const g=createGame(2,{profile,startEpoch:1,stock:'deathmatch'})
  const p=g.players[0],town=find(g,'town')
  const last=profile==='EE'?14:15
  // Isolate progression from collection time. Enough food and minerals for every age.
  p.food=p.gold=p.iron=50000
  assert.equal(order(g,town,'research'),'epoch')
  let n=0
  for(let i=2;i<=last;i++){
    const {food,gold,iron,ms}=epochs[i]
    const before=[p.food,p.gold,p.iron]
    assert.equal(order(g,town,'advance'),'prerequisite')
    while(n<2*(i-1)-1){
      build(g,-35+n%9*8,32+Math.floor(n/9)*7)
      n++
    }
    assert.equal(order(g,town,'advance'),null)
    assert.equal(order(g,town,'advance'),'queued')
    assert.deepEqual([p.food,p.gold,p.iron],[before[0]-food,before[1]-gold,before[2]-iron])
    tick(g,ms/500-1)
    assert.equal(p.epoch,i-1)
    const saved=JSON.parse(JSON.stringify(g))
    step(g);step(saved)
    assert.deepEqual(saved,g)
    assert.equal(p.epoch,i)
  }
  assert.equal(advancement(p,g.settings),null)
  assert.equal(order(g,town,'advance'),'prerequisite')
})

test('queued advance follows active production, cancellation is atomic and cannot double-refund',()=>{
  const g=createGame(),town=find(g,'town'),p=g.players[0]
  build(g,-10,9)
  for(let i=0;i<2;i++)assert.equal(order(g,town,'train',{kind:'villager'}),null)
  assert.equal(order(g,town,'advance'),null)
  assert.deepEqual(town.queue.map(j=>j.kind),['villager','advance','villager'])
  tick(g,60)
  assert.equal(order(g,town,'cancel',{kind:'advance'}),null)
  assert.equal(order(g,town,'cancel',{kind:'advance'}),'site')
  assert.equal(p.food,1100)
  assert.equal(p.gold,500)
  assert.equal(p.epoch,3)
})

test('farms need a granary, are worked individually and return recurring food without consuming HP',()=>{
  const g=createGame(2,{stock:'deathmatch'}),p=g.players[0],worker=find(g,'villager')
  assert.equal(order(g,worker,'build',{kind:'farm',x:10,z:16}),'granary')
  const granary=build(g,10,16,'granary')
  const farm=build(g,14,16,'farm')
  const other=g.entities.find(e=>e.type==='villager'&&e.owner===0&&e!==worker)
  assert.equal(order(g,other,'gather',{target:farm.id}),'occupied')
  const before=p.food
  tick(g,200)
  assert.ok(p.food>before)
  assert.equal(farm.hp,farm.maxHp)
  assert.equal(worker.order.target,farm.id)
  assert.equal(order(g,granary,'research',{kind:'irrigation'}),null)
  tick(g,60)
  assert.equal(harvestCost(p,'farm'),1700)
  granary.hp=0;tick(g,60)
  assert.equal(worker.order,null)
})

test('previous research at start, all five economic chains and locked follow-up technologies',()=>{
  const g=createGame(2,{startEpoch:14,stock:'deathmatch'})
  const p=g.players[0],town=find(g,'town'),granary=build(g,10,16,'granary')
  assert.equal(p.tech.length,technologies.filter(t=>t.epoch<14).length)
  for(const tech of technologies.filter(t=>t.epoch===14)){
    const site=tech.site==='town'?town:granary
    assert.equal(order(g,site,'research',{kind:tech.id}),null)
    tick(g,tech.ticks)
  }
  assert.equal(p.tech.length,23)
  assert.ok(p.tech.includes('commercialLaw'))
  for(const source of ['tree','stone','farm','iron','gold'])assert.ok(harvestCost(p,source)<1700)
  const early=createGame()
  assert.equal(order(early,find(early,'town'),'research',{kind:'saw'}),'epoch')
  assert.equal(order(early,find(early,'town'),'research',{kind:'irrigation'}),'site')
})
