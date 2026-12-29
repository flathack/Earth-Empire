import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {medicalRank,medicalResearch} from '../web/medicine.js'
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

test('private comparison counts price deviations but rejects missing links',async()=>{
  const {auditMedicine}=await import('../tools/medicine-audit.mjs')
  const costs=[],effects=[],areas=[]
  const fields={citizenCombat:['Angriff','Lebenspunkte','Lebenspunkte'],citizenSpeed:['Bewegung'],
    population:['Bevölkerungsgrenze'],healing:['Bereichseffekt']}
  for(const t of medicalResearch){
    costs.push({Kennung:t.id,Zuordnungen:'b  Hospital',Block:t.epoch,Nahrung:t.price.food,
      Holz:t.price.wood??0,Stein:0,Gold:t.price.gold??0,Eisen:0,Zeit_roh:t.ticks*500})
    const attrs=fields[t.id.slice(0,-1)]
    for(const [i,Attribut] of attrs.entries())effects.push({Aktion:'Attribut',Forschung:t.id,Attribut,
      Zielgebiet:t.healing?'b  Hospital':String(i),WertA:Attribut==="Angriff"?[3,2,2,3,3,3][t.citizenCombat-1]:5,WertB:0,Wirkbereich:t.id})
    if(t.healing)areas.push({Name:t.id,Radius_roh:[2,3,5,7,9][t.healing],F140:[2,3,4,5,7][t.healing]})
    if(t.requires)effects.push({Aktion:'Freischaltung',Forschung:t.requires,Zieltechnik:t.id})
  }
  const site={Kennung:'b  Hospital',Block:3,LP:1000,Nahrung:0,Holz:250,Stein:100,Gold:0,Eisen:0,Zeit_roh:110000}
  const compare=()=>auditMedicine(costs,effects,[site],areas)
  costs[0].Gold++
  assert.deepEqual(compare(),{prices:17,population:4,radii:4,hpTargets:2,building:true})
  effects.pop()
  assert.throws(compare,/population4/)
})
