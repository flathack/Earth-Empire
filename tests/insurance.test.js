import test from 'node:test'
import assert from 'node:assert/strict'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {playerView,updateVision} from '../src/visibility.js'
import {insuredPrice} from '../src/insurance.js'
import {presetMatch,send,tick,verify} from './preset-match.mjs'

const start=()=>presetMatch('AoC',5,4)
function recruit(data){
  send(data,{type:'train',kind:'villager',ids:[1]})
  tick(data.game,65)
  return data.game.entities.at(-1)
}
const build=(data,kind='house')=>{
  send(data,{type:'build',ids:[3],kind,x:-17.125,z:8.625})
  return data.game.entities.at(-1)
}

test('combat loss pays once, only for new AoC insurance, without leaking receipts',()=>{
  for(const [profile,preset,legacy] of [['AoC',5],['AoC',5,true],['EE',5],['AoC',6]]){
    const data=presetMatch(profile,preset,4),g=data.game,p=g.players[0]
    if(legacy){
      delete p.insurance
      delete data.replay.initial.game.players[0].insurance
    }
    const active=profile==='AoC'&&preset===5&&!legacy
    const worker=recruit(data),id=worker.id,paid=15000-p.food
    assert.equal(worker.insured,active?'villager':undefined)
    send(data,{type:'move',ids:[id],x:5,z:-12})
    tick(g,96)
    const view=playerView(g,1,updateVision(g)[1])
    assert.equal(view.entities.find(e=>e.id===id).insured,undefined)
    assert.equal(view.players[0],null)
    verify(data)
    send(data,{type:'attack',ids:[31,32],target:id},1)
    tick(g,100)
    assert.equal(worker.hp,0)
    assert.equal(p.food,15000-paid+(active?Math.floor(paid/10):0))
    verify(data)
  }
})

test('construction and destruction reimburse each resource, abandonment never pays twice',()=>{
  for(const duration of [0,45,160]){
    const data=start(),g=data.game,p=g.players[0],site=build(data)
    tick(g,duration)
    assert.deepEqual(insuredPrice(g,site),{wood:50,stone:40})
    const saved=verify(data)
    saved.game.entities.at(-1).insured='temple'
    assert.throws(()=>checkSave(saved),IncompatibleSave)
    if(duration===160){
      assert.equal(site.buildLeft,0)
      site.hp=0
      tick(g,2)
      assert.deepEqual([p.wood,p.stone],[14955,4964])
    }else{
      send(data,{type:'abandon',ids:[site.id]})
      const balance=[p.wood,p.stone]
      tick(g,2)
      assert.deepEqual([p.wood,p.stone],balance)
      verify(data)
    }
  }
})

test('staffing, starting units and conversion do not generate income',()=>{
  const data=start(),g=data.game,p=g.players[0],worker=recruit(data)
  send(data,{type:'populate',target:1,ids:[worker.id]})
  tick(g,65)
  assert.equal(worker.hp,0)
  assert.equal(p.food,14950)
  verify(data)
  g.entities.find(e=>e.id===3).hp=0
  tick(g,1)
  assert.equal(p.food,14950)
  send(data,{type:'train',kind:'soldier',ids:[2]})
  tick(g,200)
  const troop=g.entities.at(-1)
  assert.ok(insuredPrice(g,troop))
  const priest={type:'priest',x:troop.x+1,z:troop.z,owner:1,id:g.nextId++,hp:100,maxHp:100,
    order:{type:'convert',target:troop.id,left:1}}
  g.entities.push(priest)
  const balances=g.players.map(p=>[p.food,p.iron,p.gold])
  tick(g,1)
  assert.equal(troop.owner,1)
  assert.equal(troop.insured,undefined)
  troop.hp=0
  tick(g,1)
  assert.deepEqual(g.players.map(p=>[p.food,p.iron,p.gold]),balances)
})

test('sinking pays for the ferry and paid passengers, excluding the starting crew',()=>{
  const data=start(),g=data.game,p=g.players[0],worker=recruit(data)
  const crew=g.entities.find(e=>e.id===3)
  g.entities=g.entities.filter(e=>e!==worker&&e!==crew)
  const ferry={id:g.nextId++,type:'boat',owner:0,transport:true,insured:'transport',hp:0,passengers:[worker,crew]}
  g.entities.push(ferry)
  const wood=insuredPrice(g,ferry).wood
  tick(g,2)
  assert.equal(p.food,14955)
  assert.equal(p.wood,15000+Math.floor(wood/10))
})

test('coverage must match the initial profile and revision',()=>{
  const data=start()
  recruit(data)
  for(const change of [s=>delete s.game.players[0].insurance,s=>s.game.players[1].insurance=1,
    s=>s.game.players[0].insurance=2,s=>s.game.entities.at(-1).insured='phalanx']){
    const saved=verify(data)
    change(saved)
    assert.throws(()=>checkSave(saved),IncompatibleSave)
  }
})

test('a gate opened free of charge retains only the original wall cost',()=>{
  const data=start(),g=data.game,x=-23.83720930232552,z=9.883720930232684
  send(data,{type:'wallLine',ids:[3,4,5,6],version:g.forts,x,z,endX:x+6.03,endZ:z+2.41})
  tick(g,600)
  const wall=g.entities.filter(e=>e.type==='wall')[2]
  const paid=insuredPrice(g,wall)
  send(data,{type:'openGate',kind:'gate',ids:[wall.id]})
  assert.equal(wall.type,'gate')
  assert.deepEqual(insuredPrice(g,wall),paid)
  verify(data)
})

test('upgrading a queued soldier preserves the paid tier through replay and graduation',()=>{
  const data=presetMatch('AoC',5,3),g=data.game,base=g.entities[0],camp=g.entities[1]
  build(data,'barracks')
  tick(g,200)
  send(data,{type:'advance',ids:[base.id]})
  tick(g,base.queue[0].total)
  send(data,{type:'upgrade',kind:'phalanx',ids:[camp.id]})
  send(data,{type:'train',kind:'spearman',ids:[camp.id]})
  const paid=camp.queue[1].paid
  tick(g,camp.queue[0].total)
  assert.equal(camp.queue[0].trainedAs,'spearman')
  verify(data)
  tick(g,camp.queue[0].total)
  const soldier=g.entities.at(-1)
  assert.equal(soldier.unit,'phalanx')
  assert.deepEqual(insuredPrice(g,soldier),paid)
  verify(data)
})
