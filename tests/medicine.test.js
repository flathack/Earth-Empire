import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {careLabel,medicalRank,medicalResearch,spaceDockResearch,spaceDockRepairRank,spaceDockRepair,medicalLabel} from '../web/medicine.js'
import {available,enabled} from '../web/research.js'
import {kernel} from '../web/kernel.js'
import {hospitalModel} from '../web/hospital.js'
import {population} from '../web/population.js'
import {footprint} from '../web/construction.js'
import {heal,strengthen} from '../src/medicine.js'

function run(game,n){while(n-->0)step(game)}
const find=(game,type,owner=0)=>game.entities.find(e=>e.type===type&&e.owner===owner)
const build=game=>command(game,0,{type:'build',ids:[find(game,'villager').id],kind:'hospital',x:-10.125,z:8.25})
function setup(profile,startEpoch){
  const game=createGame(2,{profile,startEpoch,stock:'deathmatch'})
  assert.equal(build(game),null)
  run(game,300)
  const site=find(game,'hospital')
  assert.deepEqual([site.x,site.z,site.buildLeft],[-10.125,8.25,0])
  return {game,site}
}
for(const profile of ['EE','AoC'])for(const tech of medicalResearch)
test(profile+' buys '+tech.id+' on its first available turn, loads and replays',()=>{
  const {game,site}=setup(profile,tech.epoch)
  const p=game.players[0],stock=[p.food,p.wood,p.gold]
  const fog=updateVision(game),data={version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
  const cmd={type:'research',ids:[site.id],kind:tech.id}
  const effect=tech.id.slice(0,-1)
  assert.equal(medicalRank(p,effect),tech[effect]-1)
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  assert.equal(command(game,0,cmd),'queued')
  run(game,tech.ticks-1)
  assert.equal(medicalRank(p,effect),tech[effect]-1)
  const restored=JSON.parse(JSON.stringify(data))
  checkSave(restored)
  step(game)
  step(restored.game)
  checkSave(restored)
  assert.equal(checksum(game),checksum(restored.game))
  assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  assert.deepEqual([p.food+tech.price.food,p.wood+(tech.price.wood??0),p.gold+(tech.price.gold??0)],stock)
  assert.equal(medicalRank(p,effect),tech[effect])
  assert.equal(command(game,0,cmd),'epoch')
})

test('Space Dock Repair research is confined to AoC Epoch XV and stores live state',()=>{
  const tech=spaceDockResearch[0]
  assert.deepEqual([tech.id,tech.site,tech.epoch,tech.price,tech.ticks,tech.spaceDockRepair,tech.de,tech.en],
    ['spaceDockRepair','hospital',15,{gold:250,iron:250},50,1,'Weltraumhafen-Reparatur','Space Dock Repair'])
  assert.deepEqual([kernel.space_dock_repair_epoch(),kernel.space_dock_repair_cost(0),
    kernel.space_dock_repair_cost(1),kernel.space_dock_repair_ticks()],[15,250,250,50])
  const aoc=createGame(2,{profile:'AoC',startEpoch:14,stock:'deathmatch'})
  assert.equal(enabled(aoc,tech),true)
  assert.equal(available(aoc.players[0],tech),false)
  aoc.players[0].epoch=15
  assert.equal(available(aoc.players[0],tech),true)
  const ee=createGame(2,{profile:'EE',startEpoch:14,stock:'deathmatch'})
  assert.equal(enabled(ee,tech),false)
  const old=createGame(2,{profile:'AoC',startEpoch:15,stock:'deathmatch'})
  delete old.medicine
  assert.equal(enabled(old,tech),false)
})

test('Space Dock Repair needs both metals and no food',()=>{
  const {game,site}=setup('AoC',15)
  const p=game.players[0]
  const order={type:'research',ids:[site.id],kind:'spaceDockRepair'}
  for(const [gold,iron] of [[249,250],[250,249]]){
    Object.assign(p,{food:1000,gold,iron})
    const before=checksum(game)
    assert.equal(command(game,0,order),'resources')
    assert.equal(checksum(game),before)
  }
  Object.assign(p,{food:0,gold:250,iron:250})
  assert.equal(command(game,0,order),null)
  assert.deepEqual([p.food,p.gold,p.iron],[0,0,0])
})

test('AoC buys Space Dock Repair on its first available turn, loads and replays',()=>{
  const tech=spaceDockResearch[0]
  const {game,site}=setup('AoC',15)
  const p=game.players[0],stock=[p.food,p.gold,p.iron]
  const fog=updateVision(game),data={version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
  const cmd={type:'research',ids:[site.id],kind:tech.id}
  assert.equal(spaceDockRepairRank(p),0)
  assert.deepEqual(spaceDockRepair(p),{rate:4,radius:8})
  assert.equal(medicalLabel(tech,'de',p),'Weltraumreparatur · +8 TP/s · 11 m')
  assert.equal(medicalLabel(tech,'en',p),'Space dock repair · +8 HP/s · 11 m')
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  assert.equal(command(game,0,cmd),'queued')
  run(game,tech.ticks-1)
  const restored=JSON.parse(JSON.stringify(data))
  checkSave(restored)
  assert.equal(restored.game.players[0].tech.includes(tech.id),false)
  step(game)
  step(restored.game)
  checkSave(restored)
  assert.equal(checksum(game),checksum(restored.game))
  assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  assert.deepEqual([p.food,p.gold,p.iron],[stock[0],stock[1]-250,stock[2]-250])
  assert.equal(spaceDockRepairRank(p),1)
  assert.deepEqual(spaceDockRepair(p),{rate:8,radius:11})
  assert.equal(command(game,0,cmd),'epoch')
  assert.equal(p.tech.filter(id=>id===tech.id).length,1)
})

test('Space Dock Repair is rejected in EE, before Epoch XV and in forged saves',()=>{
  const tech=spaceDockResearch[0]
  const ee=setup('EE',14),early=setup('AoC',14)
  assert.equal(command(ee.game,0,{type:'research',ids:[ee.site.id],kind:tech.id}),'invalid')
  assert.equal(command(early.game,0,{type:'research',ids:[early.site.id],kind:tech.id}),'epoch')
  const earlyData={version:1,seats:['a','b'],game:early.game}
  early.game.players[0].tech.push(tech.id)
  assert.throws(()=>checkSave(earlyData),IncompatibleSave)
  early.game.players[0].tech.pop()
  early.site.queue=[{kind:tech.id,total:tech.ticks,left:1}]
  assert.throws(()=>checkSave(earlyData),IncompatibleSave)
  const eeData={version:1,seats:['a','b'],game:ee.game}
  ee.game.players[0].tech.push(tech.id)
  assert.throws(()=>checkSave(eeData),IncompatibleSave)
})

test('placement, sight, construction costs, private orders and destroyed laboratories',()=>{
  assert.equal(build(createGame(2,{startEpoch:2})),'epoch')
  const {game,site}=setup('EE',3),p=game.players[0]
  assert.equal(build(game),'occupied')
  assert.deepEqual([p.wood,p.stone,site.maxHp],[14750,4900,1000])
  assert.equal(command(game,0,{type:'research',ids:[site.id],kind:'citizenCombat1'}),null)
  const scout=find(game,'villager',1)
  Object.assign(scout,{x:site.x+2.5,z:site.z})
  const fog=updateVision(game)
  const enemy=playerView(game,1,fog[1])
  assert.equal(find(enemy,'hospital').queue,undefined)
  assert.equal(enemy.players[0],null)
  assert.equal(find(playerView(game,0,fog[0]),'hospital').queue.length,1)
  run(game,59)
  site.hp=0
  step(game)
  assert.equal(find(game,'hospital'),undefined)
  assert.ok(!p.tech.includes('citizenCombat1'))
})

test('wounds keep their fraction, future citizens and passengers receive the new maximum',()=>{
  const {game,site}=setup('EE',3)
  const worker=find(game,'villager')
  worker.x=-22
  worker.hp=13
  assert.equal(command(game,0,{type:'research',ids:[site.id],kind:'citizenCombat1'}),null)
  run(game,60)
  assert.deepEqual([worker.hp,worker.maxHp],[15,75])
  const id=game.nextId
  assert.equal(command(game,0,{type:'train',ids:[find(game,'town').id],kind:'villager'}),null)
  run(game,56)
  const fresh=game.entities.find(e=>e.id===id)
  assert.deepEqual([fresh.hp,fresh.maxHp],[75,75])
  const dog={type:'dog',hp:12,maxHp:40,owner:0}
  const passenger={type:'villager',hp:13,maxHp:65}
  strengthen({players:game.players,entities:[dog,{owner:0,passengers:[passenger]}]},0)
  assert.deepEqual([dog.hp,dog.maxHp,passenger.hp,passenger.maxHp],[15,50,15,75])
})

test('healing respects ownership, timing, injury, distance and overlapping buildings',()=>{
  const {game,site}=setup('AoC',5)
  const unit=find(game,'soldier')
  Object.assign(unit,{hp:10,x:site.x+3,z:site.z,order:null})
  run(game,9)
  assert.equal(unit.hp,10)
  step(game)
  assert.equal(unit.hp,13)
  const fixtures=[{...unit,x:unit.x+.001},{...unit,owner:1},{...unit,hp:0},{...unit,type:'boat'},
    {...unit,hp:unit.maxHp-1},{...unit,type:'dog'}]
  heal({players:game.players,entities:[site,{...site},unit,...fixtures]})
  assert.deepEqual([unit,...fixtures].map(u=>u.hp),[16,13,13,0,13,unit.maxHp,16])
  heal({players:game.players,entities:[{...site,hp:0},{...site,buildLeft:1},{...site,planned:true},unit]})
  assert.equal(unit.hp,16)
})

test('later starts combine attack, health, movement and population',()=>{
  for(const [profile,startEpoch,hp,hit,speed,capacity] of [
    ['EE',3,65,15,.36,200],['EE',4,75,24,.36,200],['AoC',15,125,63,.432,220],
  ]){
    const game=createGame(2,{profile,startEpoch})
    const a=find(game,'villager'),b=find(game,'villager',1)
    assert.equal(a.hp,hp)
    assert.equal(population(game,0).capacity,capacity)
    Object.assign(b,{x:a.x+.6,z:a.z})
    assert.equal(command(game,0,{type:'attack',ids:[a.id],target:b.id}),null)
    step(game)
    assert.equal(hp-b.hp,hit)
    const {x,z}=a
    assert.equal(command(game,0,{type:'move',ids:[a.id],x:x-5,z}),null)
    step(game)
    assert.ok(Math.abs(Math.hypot(a.x-x,a.z-z)-speed)<1e-8)
  }
})

test('only completed research opens slots including reservations, even after demolition',()=>{
  const {game,site}=setup('AoC',5)
  const train={type:'train',ids:[find(game,'town').id],kind:'villager'}
  while(population(game,0).free)game.entities.push({...find(game,'villager'),id:game.nextId++})
  assert.equal(command(game,0,{type:'research',ids:[site.id],kind:'population1'}),null)
  run(game,59)
  assert.equal(command(game,0,train),'population')
  step(game)
  site.hp=0
  step(game)
  assert.equal(command(game,0,train),null)
  assert.deepEqual(population(game,0),{active:200,reserved:1,capacity:205,free:4})
})

test('a late legacy save keeps its original cap and rejects injected medical state',()=>{
  const game=createGame(2,{profile:'AoC',startEpoch:15})
  delete game.medicine
  for(const p of game.players)p.tech=p.tech.filter(id=>!medicalResearch.some(t=>t.id===id))
  for(const e of game.entities)if(e.type==='villager')e.hp=e.maxHp=65
  const data={version:1,seats:['a','b'],game}
  checkSave(data)
  assert.equal(population(game,0).capacity,200)
  assert.equal(build(game),'invalid')
  game.players[0].tech.push('population1')
  assert.throws(()=>checkSave(data),IncompatibleSave)
  game.medicine=2
  assert.throws(()=>checkSave(data),/Medizinversion/)
})

test('invalid hospital queues and fabricated health cannot be loaded',()=>{
  const {game,site}=setup('EE',5),data={version:1,seats:['a','b'],game}
  const job={kind:'population1',left:1,total:60}
  for(const bad of [{left:0},{left:61},{total:70},{kind:'villager'},{kind:'population2'}]){
    site.queue=[{...job,...bad}]
    assert.throws(()=>checkSave(data),IncompatibleSave)
  }
  site.queue=[job]
  checkSave(data)
  find(game,'villager').maxHp++
  assert.throws(()=>checkSave(data),IncompatibleSave)
})

test('all parts of the ward fit inside its construction circle',()=>{
  const model=hospitalModel(0x4477ff)
  assert.equal(model.children.length,3)
  const radius=footprint({type:'hospital'})
  for(const mesh of model.children){
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++)assert.ok(Math.hypot(p.getX(i),p.getZ(i))<=radius)
  }
})

function medicalFixture(){
  const costs=[],effects=[],areas=[]
  for(const t of medicalResearch){
    costs.push({Kennung:t.id,Zuordnungen:'b  Hospital',Block:t.epoch,Nahrung:t.price.food,
      Holz:t.price.wood??0,Stein:0,Gold:t.price.gold??0,Eisen:0,Zeit_roh:t.ticks*500})
    const add=(Attribut,Zielgebiet,WertA,WertB=0)=>effects.push({Aktion:'Attribut',Forschung:t.id,
      Attribut,Zielgebiet,WertA,WertB,Wirkbereich:t.id})
    if(t.citizenCombat){
      const rank=t.citizenCombat
      add('Lebenspunkte','Domestic Wolf',0,rank===5 ? 1.29 : rank<5 ? 0.7 : 1)
      add('Angriff','Citizens 2',[3,2,2,3,3,3][rank-1])
      add('Lebenspunkte','Citizens 1',0,rank<5 ? 0.7 : 1)
    }
    if(t.citizenSpeed)add('Bewegung','Citizens 1',.05)
    if(t.population)add('Bevölkerungsgrenze','',5)
    if(t.healing)add('Bereichseffekt','b  Hospital',0)
    if(t.healing)areas.push({Name:t.id,Radius_roh:[2,3,5,7,9][t.healing],F140:[2,3,4,5,7][t.healing]})
    if(t.requires)effects.push({Aktion:'Freischaltung',Forschung:t.requires,Zieltechnik:t.id})
  }
  const site={Kennung:'b  Hospital',Block:3,LP:1000,Nahrung:0,Holz:250,Stein:100,Gold:0,Eisen:0,Zeit_roh:110000}
  return {costs,effects,site,areas}
}

test('private comparison counts price deviations but rejects missing links',async()=>{
  const {auditMedicine}=await import('../tools/medicine-audit.mjs')
  const {costs,effects,site,areas}=medicalFixture()
  const compare=()=>auditMedicine(costs,effects,[site],areas)
  costs[0].Gold++
  assert.deepEqual(compare(),{prices:17,population:4,radii:4,hpTargets:2,building:true})
  effects.pop()
  assert.throws(compare,/population4/)
})

test('hospital audit distinguishes citizen and dog effects at every rank',async()=>{
  const {auditMedicine}=await import('../tools/medicine-audit.mjs')
  for(const [id,target,change] of [
    ['citizenCombat1','Citizens 2',{Zielgebiet:'Citizens 1'}],
    ['citizenCombat2','Citizens 1',{WertB:.71}],
    ['citizenCombat3','Domestic Wolf',{Zielgebiet:'Citizens 1'}],
    ['citizenCombat4','Citizens 2',{WertA:2}],
    ['citizenCombat5','Citizens 1',{WertB:1.29}],
    ['citizenCombat5','Domestic Wolf',{WertB:1}],
    ['citizenCombat6','Domestic Wolf',{WertA:''}],
    ['citizenSpeed1','Citizens 1',{Zielgebiet:'Domestic Wolf'}],
    ['citizenSpeed2','Citizens 1',{WertA:.04}],
    ['citizenSpeed3','Citizens 1',{WertB:.05}],
    ['citizenSpeed4','Citizens 1',{Zielgebiet:'Citizens 2'}],
  ]){
    const {costs,effects,site,areas}=medicalFixture()
    Object.assign(effects.find(e=>e.Forschung===id&&e.Zielgebiet===target),change)
    assert.throws(()=>auditMedicine(costs,effects,[site],areas),new RegExp(id))
  }
})

for(const profile of ['EE','AoC'])test(profile+' saves just before a pulse on the edge of two hospitals',()=>{
  const {game,site}=setup(profile,5)
  const worker=find(game,'villager')
  assert.equal(command(game,0,{type:'build',ids:[worker.id],kind:'hospital',x:site.x+6,z:site.z}),null)
  run(game,300)
  const sites=game.entities.filter(e=>e.type==='hospital')
  assert.equal(sites.length,2)
  assert.ok(sites.every(e=>!e.buildLeft))
  Object.assign(worker,{x:site.x+3,z:site.z,hp:10,order:null})
  const fog=updateVision(game)
  const data={version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
  run(game,9)
  assert.equal(worker.hp,10)
  const copy=JSON.parse(JSON.stringify(data))
  checkSave(copy)
  for(const state of [game,copy.game]){
    step(state)
    assert.equal(find(state,'villager').hp,13)
    run(state,10)
    assert.equal(find(state,'villager').hp,16)
  }
  checkSave(copy)
  assert.equal(checksum(game),checksum(copy.game))
  assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
})

test('hospital batches survive WASM growth and reuse with eight different owners',()=>{
  const players=Array.from({length:8},(_,seat)=>({tech:Array.from({length:seat%5},(_,i)=>'healing'+(i+1))}))
  const hospitals=players.map((_,owner)=>({type:'hospital',owner,x:owner*20.25,z:.375,hp:1}))
  for(const size of [8,8192,8]){
    const patients=Array.from({length:size},(_,i)=>({
      type:'villager',owner:i%8,x:hospitals[i%8].x+2,z:.375,hp:1,maxHp:65,
    }))
    heal({players,entities:[...patients,...hospitals.toReversed()]})
    for(const p of patients)assert.equal(p.hp,[3,4,5,6,8][p.owner%5])
  }
})

test('continental healing reaches beyond the walls at every rank and matches both HUD languages',()=>{
  for(const housing of [2,3])for(let rank=0;rank<=4;rank++){
    const large=housing>=3
    const radius=[2,3,5,7,9][rank]+(large?6:0)
    const player={tech:medicalResearch.filter(t=>t.healing<=rank).map(t=>t.id)}
    const site={type:'hospital',owner:0,x:0,z:0,hp:100,...large?{housing:2}:{}}
    const patients=[radius,radius+.001].map(x=>({type:'villager',owner:0,hp:1,maxHp:65,x,z:0}))
    const game={housing,players:[player],entities:[site,...patients]}
    heal(game)
    assert.equal(patients[0].hp,1+kernel.medical_rate(rank))
    assert.equal(patients[1].hp,1)
    for(const lang of ['de','en'])assert.ok(careLabel(rank,lang,large).endsWith(' '+radius+' m'))
  }
})
