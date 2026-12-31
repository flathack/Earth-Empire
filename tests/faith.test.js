import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision,playerView,canTarget} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {fortitudeDelay,invocationStatus,invocationTarget,templeResearch,specialists,faithRange,faithHealth,templeRadius} from '../web/faith.js'
import {population} from '../web/population.js'
import {templeModel} from '../web/temple.js'
import {footprint} from '../web/construction.js'

function run(game,n){while(n-->0)step(game)}
const find=(game,type,owner=0)=>game.entities.find(e=>e.type===type&&e.owner===owner)
const order=(game,e,type,options={})=>command(game,e.owner,{type,ids:[e.id],...options})
const specimen=(game)=>({version:1,seats:['a','b'],game})
function setup(profile,startEpoch){
  const game=createGame(2,{profile,startEpoch,stock:'deathmatch'})
  const worker=find(game,'villager')
  assert.equal(order(game,worker,'build',{kind:'temple',x:-10.125,z:8.25}),null)
  run(game,300)
  const site=find(game,'temple')
  assert.deepEqual([site.x,site.z,site.buildLeft],[-10.125,8.25,0])
  return {game,site,p:game.players[0]}
}
function train(game,kind){
  const id=game.nextId
  assert.equal(order(game,find(game,'temple'),'train',{kind}),null)
  run(game,specialists[kind].ticks)
  const trained=game.entities.find(e=>e.id===id)
  assert.equal(trained.type,kind)
  assert.equal(trained.hp,faithHealth(game.players[0],kind))
  return trained
}
function start(game,actor,type,options){
  const fog=updateVision(game),data={...specimen(game),fog,replay:recordFrom(game,fog)}
  const cmd={type,ids:[actor.id],...options}
  assert.ok(canTarget(game,fog[0],cmd))
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  return data
}
function finish(data,n){
  const saved=JSON.parse(JSON.stringify(data))
  checkSave(saved)
  run(data.game,n)
  run(saved.game,n)
  checkSave(saved)
  assert.equal(checksum(data.game),checksum(saved.game))
  assert.equal(checksum(data.game),checksum(replay(data.replay,data.game.tick)))
}

for(const profile of ['EE','AoC'])for(const tech of templeResearch.filter(t=>profile==='AoC'||t.epoch<=14))
test(profile+' buys '+tech.id+' with exact costs, load and replay',()=>{
  const {game,site,p}=setup(profile,tech.epoch)
  const {food,wood,gold}=p
  if(tech.requires)assert.ok(p.tech.includes(tech.requires))
  const data=start(game,site,'research',{kind:tech.id})
  assert.equal(order(game,site,'research',{kind:tech.id}),'queued')
  run(game,tech.ticks-1)
  assert.ok(!p.tech.includes(tech.id))
  finish(data,1)
  assert.ok(p.tech.includes(tech.id))
  assert.deepEqual([p.food,p.wood,p.gold],[food-(tech.price.food??0),wood,gold-(tech.price.gold??0)])
  assert.equal(order(game,site,'research',{kind:tech.id}),'epoch')
})

for(const [role,id,epoch,before,after] of [
  ['priest','priestHp1',2,100,110],['prophet','prophetHp1',1,150,165],
])test(role+' wounds rescale once and new recruits inherit the maximum',()=>{
  const {game,site}=setup('EE',epoch)
  const first=train(game,role)
  first.hp=before/5
  assert.equal(order(game,site,'research',{kind:id}),null)
  run(game,60)
  assert.deepEqual([first.hp,first.maxHp],[after/5,after])
  assert.equal(train(game,role).hp,after)
  assert.equal(population(game,0).active,8)
})

test('the two conversion permissions are independent, including a captured queue',()=>{
  const {game,site,p}=setup('EE',8)
  p.tech=p.tech.filter(id=>id!=='conversionTarget1')
  const priest=train(game,'priest')
  const other={...priest,owner:1,id:game.nextId++,x:priest.x+2}
  game.entities.push(other)
  const barracks=find(game,'barracks',1)
  Object.assign(barracks,{x:priest.x+5,z:priest.z})
  const convert=target=>order(game,priest,'convert',{target:target.id})
  assert.equal(convert(other),'conversion')
  assert.equal(convert(barracks),'conversion')
  assert.equal(order(game,site,'research',{kind:'conversionTarget2'}),null)
  run(game,60)
  assert.equal(convert(other),'conversion')
  barracks.rally={type:'move',x:1,z:1}
  assert.equal(order(game,barracks,'train',{kind:'soldier'}),null)
  const data=start(game,priest,'convert',{target:barracks.id})
  run(game,29)
  assert.equal(barracks.owner,1)
  finish(data,1)
  assert.equal(barracks.owner,0)
  assert.deepEqual(barracks.queue,[])
  assert.equal(barracks.rally,undefined)
  run(game,60)
  p.tech=p.tech.filter(id=>id!=='conversionTarget2')
  p.tech.push('conversionTarget1')
  barracks.owner=1
  assert.equal(convert(barracks),'conversion')
  assert.equal(convert(other),null)
  run(game,30)
  assert.equal(other.owner,0)
})

test('loss of range, protection, movement, stop and target death interrupt conversion',()=>{
  for(const reason of ['range','ward','move','stop','death','full']){
    const {game}=setup('AoC',3)
    const priest=train(game,'priest'),unit=find(game,'soldier',1)
    Object.assign(unit,{x:priest.x+8,z:priest.z})
    assert.equal(order(game,priest,'convert',{target:unit.id}),null)
    run(game,29)
    if(reason==='range')unit.x+=.001
    if(reason==='ward')game.entities.push({type:'university',id:game.nextId++,owner:1,hp:1,x:unit.x+8,z:unit.z})
    if(reason==='move'||reason==='stop')assert.equal(order(game,priest,reason,{x:-20,z:20}),null)
    if(reason==='death')unit.hp=0
    if(reason==='full')while(population(game,0).free>0)game.entities.push({...find(game,'villager'),id:game.nextId++})
    step(game)
    assert.equal(unit.owner,1,reason)
    assert.notEqual(priest.order?.type,'convert',reason)
  }
})

test('conversion respects fog, private commands, teams and simultaneous casts',()=>{
  const {game}=setup('EE',4)
  const first=train(game,'priest'),second=train(game,'priest')
  const target=find(game,'soldier',1)
  const cmd={type:'convert',target:target.id}
  assert.equal(canTarget(game,updateVision(game)[0],cmd),false)
  Object.assign(target,{x:first.x+3,z:first.z})
  game.teams=[0,0]
  assert.equal(order(game,first,'convert',cmd),'conversion')
  delete game.teams
  for(const e of [first,second])assert.equal(order(game,e,'convert',cmd),null)
  const enemy=playerView(game,1,updateVision(game)[1])
  assert.equal(find(enemy,'priest').order,undefined)
  assert.equal(find(enemy,'priest').cooldown,undefined)
  run(game,30)
  assert.equal(target.owner,0)
  assert.equal(population(game,0).active,9)
  assert.equal(population(game,1).active,5)
  assert.equal(first.cooldown,60)
  assert.equal(order(game,first,'convert',cmd),'recovering')
})

test('legacy storm pulses survive a save and the prophet, and respect temple protection',()=>{
  const {game}=setup('EE',1)
  game.faith=1
  const prophet=train(game,'prophet'),enemy=find(game,'soldier',1)
  const {x,z}=prophet
  Object.assign(enemy,{x:x+5,z})
  const hp=enemy.hp
  const data=start(game,prophet,'invoke',{x,z,kind:'storm'})
  run(game,9)
  assert.equal(enemy.hp,hp)
  step(game)
  assert.equal(enemy.hp,hp-6)
  assert.equal(prophet.power,62)
  assert.equal(playerView(game,0,updateVision(game)[0]).disasters[0].owner,undefined)
  finish(data,10)
  assert.equal(enemy.hp,hp-12)
  prophet.hp=0
  const ward={type:'temple',id:game.nextId++,owner:1,hp:100,x:enemy.x+8,z,queue:[]}
  game.entities.push(ward)
  run(game,10)
  assert.equal(enemy.hp,hp-12)
  ward.hp=0
  run(game,10)
  assert.equal(enemy.hp,hp-18)
  assert.equal(game.disasters,undefined)
})

test('late research changes range, actual walking distance, recovery, power and ward radius',()=>{
  const {game,p}=setup('AoC',15)
  const priest=train(game,'priest'),prophet=train(game,'prophet')
  assert.deepEqual([priest.hp,prophet.hp,faithRange(p,'priest'),faithRange(p,'prophet'),templeRadius(p)],[140,195,12,22,12])
  for(const [unit,speed] of [[priest,.4],[prophet,.36]]){
    Object.assign(unit,{x:-34,z:26})
    assert.equal(order(game,unit,'move',{x:-25,z:26}),null)
    step(game)
    assert.ok(Math.abs(unit.x+34-speed)<1e-8)
    unit.order=null
    unit.z=30
  }
  const enemy=find(game,'soldier',1)
  Object.assign(enemy,{x:priest.x+12,z:priest.z})
  assert.equal(order(game,priest,'convert',{target:enemy.id}),null)
  assert.equal(order(game,prophet,'invoke',{kind:'quake',x:prophet.x+22.1,z:30}),'target')
  assert.equal(order(game,prophet,'invoke',{kind:'quake',x:prophet.x+22,z:30}),null)
  run(game,30)
  assert.equal(priest.cooldown,40)
  assert.equal(enemy.owner,0)
  run(game,10)
  assert.equal(order(game,prophet,'invoke',{kind:'quake',x:prophet.x,z:30}),'power')
  run(game,320)
  assert.equal(prophet.power,100)
})

test('reject forged temple state and keep old rules inactive',()=>{
  const {game,site}=setup('EE',1)
  const prophet=train(game,'prophet')
  const data=specimen(game)
  checkSave(data)
  for(const change of [{power:101},{maxHp:99},{order:{type:'convert',left:1,target:3}}]){
    const bad=structuredClone(data)
    Object.assign(find(bad.game,'prophet'),change)
    assert.throws(()=>checkSave(bad),IncompatibleSave)
  }
  site.queue=[{kind:'priest',total:90,left:91}]
  assert.throws(()=>checkSave(data),IncompatibleSave)
  site.queue=[]
  assert.equal(order(game,prophet,'invoke',{kind:'quake',x:NaN,z:0}),'target')
  const house={id:game.nextId++,type:'house',x:prophet.x+10,z:prophet.z,owner:0,hp:500,maxHp:500,queue:[]}
  game.entities.push(house)
  assert.equal(order(game,prophet,'invoke',{kind:'storm',target:house.id}),null)
  assert.equal(order(game,prophet,'stop'),null)
  run(game,10)
  assert.equal(game.disasters,undefined)
  delete game.faith
  assert.throws(()=>checkSave(data),IncompatibleSave)
  const old=createGame(2,{startEpoch:1})
  delete old.faith
  checkSave(specimen(old))
  assert.equal(order(old,find(old,'villager'),'build',{kind:'temple',x:-10.125,z:8.25}),'invalid')
  old.faith=2
  assert.throws(()=>checkSave(specimen(old)),/Tempelversion/)
})

test('the full temple model fits in the approved footprint',()=>{
  const model=templeModel(0x4477ff)
  assert.equal(model.children.length,3)
  for(const mesh of model.children){
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++)assert.ok(Math.hypot(p.getX(i),p.getZ(i))<=footprint({type:'temple'}))
  }
})

test('private temple audit distinguishes priest, building and prophet targets',async()=>{
  const {auditTemple}=await import('../tools/faith-audit.mjs')
  const costs=[],actions=[],areas=[]
  const names={Hp:'Lebenspunkte',Speed:'Bewegung',Range:'Reichweite',
    templeWard:'Bereichseffekt',conversionCooldown:'Aufladung',
    conversionTarget1:'Priester bekehren',conversionTarget2:'Gebäude bekehren'}
  for(const t of templeResearch.filter(t=>t.epoch<=14)){
    costs.push({Kennung:t.id,Zuordnungen:'b  Temple',Block:t.epoch,Nahrung:t.price.food??0,Holz:0,
      Stein:0,Gold:t.price.gold??0,Eisen:0,Zeit_roh:15000})
    const line=t.id.replace(/\d$/,'')
    const Attribut=names[t.id]??names[line]??names[line.replace(/^(prophet|priest|conversion)/,'')]
    const Zielgebiet=t.id==='conversionTarget1'?'Priests':t.templeWard?'b  Temple':line.startsWith('prophet')?'Prophet':'Priest'
    actions.push({Aktion:'Attribut',Forschung:t.id,Attribut,Zielgebiet,Wirkbereich:t.id})
    if(t.templeWard)areas.push({Name:t.id,Radius_roh:8+t.templeWard})
    if(t.requires)actions.push({Aktion:'Freischaltung',Forschung:t.requires,Zieltechnik:t.id})
  }
  const site={Kennung:'b  Temple',Block:1,LP:1000,Nahrung:0,Holz:225,Stein:50,Gold:0,Eisen:0,Zeit_roh:100000}
  const compare=()=>auditTemple(costs,actions,[site],areas)
  costs[0].Gold++
  assert.deepEqual(compare(),{stages:28,links:18,prices:27,radii:4,building:true})
  actions.push({Aktion:'Freischaltung',Forschung:'conversionTarget1',Zieltechnik:'conversionTarget2'})
  assert.throws(compare,/conversionTarget2/)
})

for(const profile of ['EE','AoC'])test(profile+' university protects a soldier until the last hit, conversion then survives reload',()=>{
  const {game}=setup(profile,5)
  const priest=train(game,'priest')
  const enemy=find(game,'soldier',1)
  const worker=find(game,'villager',1)
  assert.equal(order(game,worker,'build',{kind:'university',x:10.125,z:-8.25}),null)
  run(game,200)
  const site=find(game,'university',1)
  assert.equal(site.buildLeft,0)
  Object.assign(enemy,{x:site.x-9,z:site.z,order:null})
  Object.assign(priest,{x:enemy.x-2,z:enemy.z})
  const cast={type:'convert',ids:[priest.id],target:enemy.id}
  assert.equal(canTarget(game,updateVision(game)[0],cast),true)
  assert.equal(command(game,0,cast),'conversion')
  const attacker=find(game,'soldier')
  Object.assign(attacker,{x:site.x-2.5,z:site.z,order:null})
  site.hp=1
  assert.equal(order(game,attacker,'attack',{target:site.id}),null)
  step(game)
  assert.ok(!game.entities.includes(site))
  const data=start(game,priest,'convert',{target:enemy.id})
  run(game,29)
  assert.equal(enemy.owner,1)
  finish(data,1)
  assert.equal(enemy.owner,0)
})

for(const profile of ['EE','AoC'])test(profile+' hospital heals newly trained priests and prophets',()=>{
  const {game}=setup(profile,5)
  const crew=find(game,'villager')
  assert.equal(order(game,crew,'build',{kind:'hospital',x:-35,z:32}),null)
  run(game,400)
  const hospital=find(game,'hospital')
  assert.equal(hospital.buildLeft,0)
  const units=['priest','prophet'].map(type=>train(game,type))
  for(const [i,unit] of units.entries())Object.assign(unit,{hp:10,x:hospital.x+(i?3:-3),z:hospital.z})
  run(game,10)
  assert.deepEqual(units.map(e=>e.hp),[13,13])
})

for(const profile of ['EE','AoC'])test(profile+' demolishing an active university releases its ward in a recorded match',()=>{
  const game=createGame(2,{profile,startEpoch:5,stock:'deathmatch'})
  const fog=updateVision(game),data={...specimen(game),fog,replay:recordFrom(game,fog)}
  const seq=[0,0]
  function issue(unit,type,options={}){
    const cmd={type,ids:[unit.id],...options}
    const seat=unit.owner
    assert.ok(canTarget(game,updateVision(game)[seat],cmd))
    assert.equal(command(game,seat,cmd),null)
    recordOrder(data,seat,++seq[seat],cmd)
  }
  issue(find(game,'villager'),'build',{kind:'temple',x:-10.125,z:8.25})
  issue(find(game,'villager',1),'build',{kind:'university',x:10.125,z:-8.25})
  run(game,300)
  issue(find(game,'temple'),'train',{kind:'priest'})
  run(game,90)
  const priest=find(game,'priest'),soldier=find(game,'soldier',1)
  issue(priest,'move',{x:3,z:-9})
  run(game,160)
  const site=find(game,'university',1)
  const cmd={type:'convert',ids:[priest.id],target:soldier.id}
  assert.equal(canTarget(game,updateVision(game)[0],cmd),true)
  assert.equal(command(game,0,cmd),'conversion')
  const stock=structuredClone(game.players[1])
  issue(site,'demolish',{kind:'university'})
  assert.deepEqual(game.players[1],stock)
  assert.ok(!game.entities.includes(site))
  issue(priest,'convert',{target:soldier.id})
  run(game,29)
  assert.equal(soldier.owner,1)
  finish(data,1)
  assert.equal(soldier.owner,0)
})

test('demolition checks ownership, a single matching idle building, and replay revision',()=>{
  const {game,site}=setup('EE',5)
  const cmd={type:'demolish',ids:[site.id],kind:'temple'}
  assert.equal(command(game,1,cmd),'ownership')
  assert.equal(command(game,0,{...cmd,kind:'hospital'}),'site')
  assert.equal(command(game,0,{...cmd,ids:[site.id,site.id]}),'site')
  delete game.faith
  assert.equal(command(game,0,cmd),'site')
  game.faith=1
  assert.equal(order(game,site,'train',{kind:'priest'}),null)
  assert.equal(command(game,0,cmd),'site')
  assert.equal(site.queue.length,1)
  run(game,90)
  assert.equal(command(game,0,cmd),null)
  assert.equal(command(game,0,cmd),'ownership')
})

for(const [role,id,oldHp,newHp] of [
  ['priest','priestHp5',140,150],['prophet','prophetHp4',195,210],
]){
  test(id+' preserves wounds, applies to recruits and respects the energy cap',()=>{
    const {game,site}=setup('AoC',15)
    const unit=train(game,role)
    assert.equal(unit.maxHp,oldHp)
    unit.hp=oldHp/5
    if(role==='prophet')unit.power=40
    assert.equal(order(game,site,'research',{kind:id}),null)
    run(game,30)
    assert.deepEqual([unit.hp,unit.maxHp],[newHp/5,newHp])
    if(role==='prophet'){
      const power=unit.power
      run(game,10)
      assert.equal(unit.power,power+3)
      unit.power=99
      run(game,10)
      assert.equal(unit.power,100)
    }
    assert.equal(train(game,role).hp,newHp)
  })
  test(id+' rejects premature purchases, foreign profiles and legacy AoC saves with injected research',()=>{
    for(const [profile,epoch,revision,error] of [
      ['EE',14,1,'invalid'],['AoC',14,2,'epoch'],['AoC',15,1,'invalid'],
    ]){
      const {game,site,p}=setup(profile,epoch)
      game.faith=revision
      checkSave(specimen(game))
      const gold=p.gold
      assert.equal(order(game,site,'research',{kind:id}),error)
      assert.equal(p.gold,gold)
      assert.deepEqual(site.queue,[])
      if(error==='invalid'){
        const fog=updateVision(game),data={...specimen(game),fog,replay:recordFrom(game,fog)}
        recordOrder(data,0,1,{type:'research',ids:[site.id],kind:id})
        assert.throws(()=>checkSave(data),/Unzulässige Forschung/)
      }
      site.queue.push({kind:id,total:30,left:1})
      assert.throws(()=>checkSave(specimen(game)),IncompatibleSave)
      site.queue.pop()
      p.tech.push(id)
      assert.throws(()=>checkSave(specimen(game)),IncompatibleSave)
    }
  })
}

for(const profile of ['EE','AoC'])test(profile+' invocation preview matches server range, recovery and energy on every tick',()=>{
  const {game,p}=setup(profile,1)
  const unit=train(game,'prophet')
  run(game,7)
  const target={x:unit.x+16,z:unit.z,kind:'quake'}
  for(const x of [target.x+.01,51,NaN]){
    const invalid={...target,x}
    assert.equal(invocationTarget(game,unit,invalid),false)
    assert.equal(order(game,unit,'invoke',invalid),'target')
  }
  assert.equal(unit.power,100)
  assert.ok(invocationTarget(game,unit,target))
  assert.equal(order(game,unit,'invoke',target),null)
  const status=()=>invocationStatus(p,unit,'storm',game.tick,'en')
  assert.equal(status().wait,43)
  assert.match(status().title,/Missing energy 10 · Ready in 5 s · Range 16 m/)
  assert.match(invocationStatus(p,unit,'storm',game.tick,'de',0,.4).title,/Bereit in 11 s/)
  target.kind='storm'
  target.target=game.nextId++
  game.entities.push({id:target.target,type:'house',x:target.x,z:target.z,owner:0,hp:500,maxHp:500,queue:[]})
  for(let i=43;i>0;i--){
    assert.equal(status().wait,i)
    assert.equal(order(game,unit,'invoke',target),i>3?'recovering':'power')
    step(game)
  }
  assert.equal(status().reason,'')
  assert.equal(order(game,unit,'invoke',target),null)
})

test('AoC Fortitude IV forecast follows the same pulse as research, including queued work',()=>{
  const {game,site,p}=setup('AoC',15)
  const priest=train(game,'priest'),prophet=train(game,'prophet')
  priest.hp=71
  prophet.hp=98
  prophet.power=0
  const data=start(game,site,'research',{kind:'priestHp5'})
  const research={type:'research',ids:[site.id],kind:'prophetHp4'}
  assert.equal(command(game,0,research),null)
  recordOrder(data,0,2,research)
  const status=()=>{
    const view=playerView(game,0,data.fog[0])
    return invocationStatus(view.players[0],prophet,'volcano',game.tick,'en',fortitudeDelay(view,0))
  }
  assert.equal(fortitudeDelay(game,0),60)
  assert.equal(fortitudeDelay(game,1),0)
  assert.match(status().title,/Ready in 35 s/)
  for(let elapsed=0;elapsed<350;elapsed++){
    assert.equal(status().wait,350-elapsed)
    if(elapsed===59){
      const saved=JSON.parse(JSON.stringify(data))
      checkSave(saved)
      step(saved.game)
      step(game)
      assert.equal(checksum(saved.game),checksum(game))
      assert.equal(prophet.power,13)
      assert.deepEqual([priest.hp,prophet.hp],[77,106])
    }else step(game)
  }
  assert.equal(prophet.power,100)
  assert.equal(status().wait,0)
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})

test('AoC forecast drops cancelled research and waits for potentially blocked training',()=>{
  const {game,site}=setup('AoC',15)
  assert.equal(order(game,site,'research',{kind:'prophetHp4'}),null)
  assert.equal(fortitudeDelay(game,0),30)
  assert.equal(order(game,site,'cancel',{kind:'prophetHp4'}),null)
  assert.equal(fortitudeDelay(game,0),0)
  assert.equal(order(game,site,'train',{kind:'priest'}),null)
  assert.equal(order(game,site,'research',{kind:'prophetHp4'}),null)
  assert.equal(fortitudeDelay(game,0),0)
  run(game,90)
  assert.equal(fortitudeDelay(game,0),30)
})
