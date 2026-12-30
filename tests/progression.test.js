import test from 'node:test'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {createGame,step,command} from '../src/sim.js'
import {advancement,epochs} from '../web/epochs.js'
import {ageBlock} from '../web/production-hud.js'
import {validateTiers} from '../web/progression.js'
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

test('previous research at start, all six economic chains and locked follow-up technologies',()=>{
  const g=createGame(2,{startEpoch:14,stock:'deathmatch'})
  const p=g.players[0],town=find(g,'town'),granary=build(g,10,16,'granary')
  assert.equal(p.tech.length,technologies.filter(t=>t.epoch<14&&!t.fortRank).length)
  assert.ok(!p.tech.some(id=>id.startsWith('fortification')))
  const temple=build(g,-35,32,'temple')
  const hospital=build(g,-10.125,8.25,'hospital')
  for(const tech of technologies.filter(t=>t.epoch===14)){
    const site=tech.site==='temple'?temple:tech.site==='hospital'?hospital:tech.site==='town'?town:granary
    assert.equal(order(g,site,'research',{kind:tech.id}),null)
    tick(g,tech.ticks)
  }
  assert.equal(p.tech.length,88)
  assert.ok(p.tech.includes('commercialLaw'))
  for(const source of ['tree','stone','farm','iron','gold'])assert.ok(harvestCost(p,source)<1700)
  const early=createGame()
  assert.equal(order(early,find(early,'town'),'research',{kind:'saw'}),'epoch')
  assert.equal(order(early,find(early,'town'),'research',{kind:'irrigation'}),'site')
})

for(const profile of ['EE','AoC'])test(profile+' preserves paid training through an age change and applies a type upgrade once after reload',()=>{
  const game=createGame(2,{profile,startEpoch:2,stock:'deathmatch'})
  const town=find(game,'town'),site=find(game,'barracks')
  const second=build(game,-35,32)
  build(game,-27,32)
  build(game,-19,32)
  const p=game.players[0]
  assert.equal(order(game,site,'train',{kind:'clubman'}),null)
  tick(game,site.queue[0].left)
  const veteran=game.entities.at(-1)
  veteran.hp=90
  const oldHp=veteran.maxHp
  assert.equal(order(game,town,'advance'),null)
  tick(game,town.queue[0].left)
  assert.equal(p.epoch,3)
  assert.equal(veteran.unit,'clubman')
  assert.equal(order(game,town,'advance'),null)
  tick(game,town.queue[0].left-30)
  assert.equal(order(game,site,'upgrade',{kind:'maceman'}),null)
  assert.equal(order(game,second,'train',{kind:'clubman'}),null)
  const paid=structuredClone(second.queue[0].paid)
  tick(game,30)
  assert.equal(p.epoch,4)
  assert.equal(veteran.unit,'clubman')
  assert.equal(second.queue[0].unit,'clubman')
  tick(game,second.queue[0].left)
  const before=game.entities.at(-1)
  assert.equal(before.unit,'clubman')
  assert.equal(order(game,second,'train',{kind:'clubman'}),null)
  tick(game,site.queue[0].left-1)
  const resumed=JSON.parse(JSON.stringify(game))
  step(game)
  step(resumed)
  assert.deepEqual(resumed,game)
  assert.equal(veteran.unit,'maceman')
  assert.equal(veteran.hp,Math.round(90*veteran.maxHp/oldHp))
  assert.equal(before.unit,'maceman')
  assert.equal(second.queue[0].unit,'maceman')
  assert.deepEqual(second.queue[0].paid,paid)
  assert.equal(order(game,site,'upgrade',{kind:'maceman'}),'epoch')
  assert.equal(order(game,site,'train',{kind:'maceman'}),null)
  assert.equal(order(resumed,find(resumed,'barracks'),'train',{kind:'maceman'}),null)
  tick(game,100)
  tick(resumed,100)
  assert.deepEqual(resumed,game)
  assert.equal(p.upgrades.filter(id=>id==='maceman').length,1)
  assert.ok(game.entities.slice(-2).every(e=>e.unit==='maceman'))
})

test('research, troop type upgrades and attribute orders are distinct',()=>{
  const game=createGame(2,{startEpoch:3,stock:'deathmatch'})
  const site=find(game,'barracks'),town=find(game,'town')
  const before=structuredClone(game)
  assert.equal(order(game,town,'research',{kind:'maceman'}),'invalid')
  assert.equal(order(game,site,'upgrade',{kind:'research'}),'epoch')
  assert.ok(order(game,find(game,'soldier'),'attribute',{kind:'maceman'}))
  assert.deepEqual(game,before)
  assert.equal(order(game,town,'research',{kind:'research'}),null)
  tick(game,town.queue[0].left)
  assert.deepEqual(game.players[0].upgrades,before.players[0].upgrades)
  assert.ok(game.players[0].tech.includes('research'))
})

test('WASM validates missing links, duplicate identifiers and cycles without contaminating the next graph',()=>{
  const base={id:'base',epoch:3},next={id:'next',requires:'base',epoch:4}
  for(const bad of [[next],[base,base],[{...base,requires:'next'},next],
    [base,{...next,epoch:3}],[{...base,epoch:15}],[{...base,epoch:2**32+1}]]){
    assert.throws(()=>validateTiers(bad,14),/progression/)
    validateTiers([next,base],14)
  }
})

for(const profile of ['EE','AoC'])test(profile+' wild food timing is separate from fishing, farming and killing deer',()=>{
  let interval=2000
  for(const [epoch,kind,food,percent] of [[3,'flintTools',75,15],[5,'falconry',100,12],
    [8,'landCare',125,9],[11,'habitatLaw',150,6],[13,'selfSupply',175,5]]){
    const game=createGame(2,{profile,startEpoch:epoch})
    const p=game.players[0],town=find(game,'town')
    const before=p.food,farm=harvestCost(p,'farm')
    assert.equal(harvestCost(p,'berries'),interval)
    assert.equal(order(game,town,'research',{kind}),null)
    assert.equal(p.food,before-food)
    tick(game,49)
    assert.equal(harvestCost(p,'carcass'),interval)
    step(game)
    interval=Math.round(interval*(100-percent)/100)
    for(const source of ['berries','carcass'])assert.equal(harvestCost(p,source),interval)
    for(const source of ['deer','fish'])assert.equal(harvestCost(p,source),2000)
    assert.equal(harvestCost(p,'farm'),farm)
  }
})

test('age control matches authority after deliveries, queued work and a second transition',()=>{
  const game=createGame(2,{profile:'AoC',startEpoch:13,stock:'deathmatch'})
  const p=game.players[0],town=find(game,'town')
  const preview=()=>ageBlock(p,advancement(p,game.settings),town.queue.length,
    town.queue.some(j=>j.kind==='advance'),
    game.entities.filter(e=>e.owner===0&&e.type==='barracks'&&!e.buildLeft).length)
  function rejected(reason){
    assert.equal(preview().reason,reason)
    assert.equal(order(game,town,'advance'),reason)
  }
  rejected('prerequisite')
  build(game,-10,9)
  const next=advancement(p,game.settings)
  p.food=0;p.gold=next.price.gold;p.iron=0
  rejected('resources')
  assert.deepEqual(preview().missing,['food','iron'])
  Object.assign(p,next.price)
  assert.equal(preview(),null)
  assert.equal(order(game,town,'advance'),null)
  rejected('queued')
  tick(game,next.ticks)
  assert.equal(p.epoch,14)
  rejected('prerequisite')
  p.food=10000
  for(let i=0;i<8;i++)assert.equal(order(game,town,'train',{kind:'villager'}),null)
  rejected('queue')
})

test('EE progression audit counts both XI fighters separately from land and naval upgrades',()=>{
  const script=fileURLToPath(new URL('../tools/check-progression.mjs',import.meta.url))
  const output=execFileSync(process.execPath,[script],{encoding:'utf8'})
  assert.match(output,/^EE research 88 of 88 fort upgrades 6 land unit pairs 39 frigate pairs 10 transport pairs 5 submarine pairs 2 fighter pairs 5$/m)
  assert.match(output,/private type-change table not checked/)
})
