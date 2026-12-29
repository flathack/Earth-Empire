import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {updateVision,canTarget,playerView} from '../src/visibility.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {sightBonus,buildingHealth,scaledHealth} from '../web/building-stats.js'
import {techById} from '../web/research.js'
import {populate} from '../src/civic.js'

const tick=(game,n)=>{while(n-->0)step(game)}
const own=(g,type)=>g.entities.find(e=>e.owner===0&&e.type===type)
const order=(g,unit,type,options)=>command(g,0,{ids:[unit.id],type,...options})
function setup(profile,startEpoch=3){
  const g=createGame(2,{profile,startEpoch,stock:'deathmatch'})
  const worker=own(g,'villager')
  assert.equal(order(g,worker,'build',{kind:'university',x:-10,z:8}),null)
  tick(g,180)
  const university=own(g,'university')
  assert.equal(university.buildLeft,0)
  return {g,p:g.players[0],worker,university}
}

for(const profile of ['EE','AoC']){
  test(profile+' six university upgrades require earlier tiers and modify only their owner',()=>{
    const {g,p,university}=setup(profile)
    const town=own(g,'town'),other=g.entities.find(e=>e.owner===1&&e.type==='town')
    const unit=own(g,'soldier'),before=unit.maxHp
    const research=kind=>order(g,university,'research',{kind})
    assert.equal(research('pulley'),'epoch')
    p.epoch=12
    assert.equal(research('gasLamp'),'epoch')
    assert.equal(research('concrete'),'epoch')
    assert.equal(order(g,town,'research',{kind:'oilLamp'}),'site')
    const prices=[p.wood,p.iron,p.stone]
    assert.equal(research('pulley'),null)
    assert.equal(order(g,university,'cancel',{kind:'pulley'}),null)
    assert.deepEqual([p.wood,p.iron,p.stone],prices)
    for(const [kind,hp,sight] of [
      ['oilLamp',4000,1],['pulley',6000,1],['lantern',6000,2],
      ['concrete',8000,2],['gasLamp',8000,3],['buildingCodes',10000,3],
    ]){
      const old=town.maxHp,range=sightBonus(p)
      assert.equal(research(kind),null)
      assert.equal(research(kind),'queued')
      tick(g,techById.get(kind).ticks-1)
      assert.deepEqual([town.maxHp,sightBonus(p)],[old,range])
      step(g)
      assert.deepEqual([town.maxHp,town.hp,sightBonus(p)],[hp,hp,sight])
      assert.equal(research(kind),'epoch')
    }
    assert.equal(other.maxHp,4000)
    assert.equal(unit.maxHp,before)
    assert.equal(university.maxHp,2500)
    assert.equal(buildingHealth('barracks',p),3750)
    assert.deepEqual([prices[0]-p.wood,prices[1]-p.iron,prices[2]-p.stone],[1325,225,675])
  })

  test(profile+' damage scaling, live construction, repair, future sites and replay',()=>{
    const {g,p,university,worker}=setup(profile,4)
    const town=own(g,'town')
    town.hp=1333
    const data={game:g,replay:recordFrom(g,updateVision(g))}
    const act=(unit,type,options)=>{
      const cmd={ids:[unit.id],type,...options}
      assert.equal(command(g,0,cmd),null)
      recordOrder(data,0,null,cmd)
    }
    act(university,'research',{kind:'pulley'})
    tick(g,56)
    act(worker,'build',{kind:'barracks',x:-17,z:9})
    const site=g.entities.at(-1)
    act(worker,'build',{kind:'house',x:-23,z:14,append:true})
    const plan=g.entities.at(-1)
    tick(g,23)
    assert.ok(site.completedHp>1&&site.buildLeft>0)
    assert.equal(plan.planned,true)
    const progress=site.completedHp
    step(g)
    assert.equal(town.hp,2000)
    assert.equal(site.maxHp,2250)
    assert.ok(site.completedHp>=progress*1.5)
    assert.deepEqual([plan.hp,plan.maxHp],[1,750])
    tick(g,220)
    assert.deepEqual([site.hp,plan.hp],[2250,750])
    act(worker,'repair',{target:town.id})
    tick(g,240)
    assert.equal(town.hp,6000)
    act(worker,'build',{kind:'settlement',x:-2,z:9})
    const settlement=g.entities.at(-1)
    tick(g,155)
    assert.equal(settlement.hp,3000)
    assert.equal(checksum(replay(data.replay,g.tick)),checksum(g))
    settlement.staff=4
    populate(worker,settlement,p)
    assert.deepEqual([settlement.type,settlement.hp],['town',6000])
    settlement.staff=14
    populate(g.entities.find(e=>e.type==='villager'&&e.hp),settlement,p)
    assert.deepEqual([settlement.type,settlement.hp],['capital',7500])
  })
}

test('sight follows the owner through team fog, exploration memory and loss of the source',()=>{
  const game=createGame(3)
  game.teams=[0,0,1]
  const source=own(game,'town')
  const enemy=game.entities.find(e=>e.type==='soldier'&&e.owner===2)
  Object.assign(source,{x:0,z:0})
  Object.assign(enemy,{x:18,z:0})
  game.entities=[source,enemy]
  const attack={type:'attack',target:enemy.id}
  game.players[1].tech.push('oilLamp')
  let fog=updateVision(game)
  for(const seat of [0,1])assert.equal(canTarget(game,fog[seat],attack),false)
  game.players[0].tech.push('oilLamp')
  fog=updateVision(game,fog)
  for(const seat of [0,1]){
    assert.ok(canTarget(game,fog[seat],attack))
    assert.equal(fog[seat].vision[51*100+68],'0')
  }
  assert.equal(playerView(game,1,fog[1]).players[0],null)
  game.entities=[enemy]
  fog=updateVision(game,fog)
  for(const seat of [0,1]){
    assert.equal(canTarget(game,fog[seat],attack),false)
    assert.equal(fog[seat].vision[50*100+68],'1')
  }
})

test('fractional health rounds up without resurrection',()=>{
  assert.equal(scaledHealth(1,2250,3000),2)
  assert.equal(scaledHealth(2249,2250,3000),2999)
  assert.equal(scaledHealth(0,2250,3000),0)
})

test('late starts apply earlier upgrades once, while legacy snapshots keep their stored research',()=>{
  const game=createGame(2,{startEpoch:13})
  assert.equal(own(game,'town').hp,10000)
  assert.equal(own(game,'barracks').hp,3750)
  assert.equal(sightBonus(game.players[0]),3)
  const legacy=structuredClone(game)
  for(const p of legacy.players)p.tech=p.tech.filter(id=>{
    const t=techById.get(id)
    return !t.buildingSight&&!t.buildingHp
  })
  for(const e of legacy.entities){
    if(e.type==='town')e.hp=e.maxHp=4000
    if(e.type==='barracks')e.hp=e.maxHp=1500
  }
  const start=recordFrom(legacy,updateVision(legacy))
  assert.equal(own(replay(start,100),'town').hp,4000)
  assert.equal(sightBonus(legacy.players[0]),0)
})

test('queued research in a destroyed university does not apply or block a new order',()=>{
  const {g,p,university,worker}=setup('EE',4)
  assert.equal(order(g,worker,'build',{kind:'university',x:-17,z:9}),null)
  tick(g,180)
  const other=g.entities.at(-1)
  assert.equal(order(g,university,'research',{kind:'pulley'}),null)
  assert.equal(order(g,other,'research',{kind:'pulley'}),'queued')
  tick(g,79)
  university.hp=0
  step(g)
  assert.equal(p.tech.includes('pulley'),false)
  assert.equal(other.hp,1000)
  assert.equal(order(g,other,'research',{kind:'pulley'}),null)
  tick(g,80)
  assert.equal(other.hp,1500)
})
