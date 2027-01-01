import test from 'node:test'
import assert from 'node:assert/strict'
import {command} from '../src/sim.js'
import {checkSave} from '../src/saves.js'
import {kernel} from '../web/kernel.js'
import {flamingBow} from '../web/flaming.js'
import {presetMatch,tick,send,verify} from './preset-match.mjs'

function setup(){
  const data=presetMatch('AoC',1,3),g=data.game
  send(data,{type:'build',ids:[3,4],kind:'archery',x:-16,z:9})
  const range=g.entities.at(-1)
  tick(g,130)
  send(data,{type:'train',ids:[range.id],kind:'bowman'})
  tick(g,80)
  const unit=g.entities.at(-1),site=g.entities.find(e=>e.id===26)
  send(data,{type:'move',ids:[31,32],x:20,z:-20},1)
  send(data,{type:'move',ids:[unit.id],x:1,z:-12})
  tick(g,100)
  const attack={type:'attack',ids:[unit.id],kind:'flaming',target:site.id}
  return {data,g,site,unit,attack}
}
function launch(ignite=true){
  const match=setup(),{data,g,site,unit,attack}=match
  for(let i=0;i<200&&!!kernel.flaming_ignites(0,g.tick+1,unit.id,site.id)!==ignite;i++)tick(g,1)
  send(data,attack)
  tick(g,1)
  assert.equal(unit.shot.flaming,1)
  assert.equal(site.hp,site.maxHp)
  assert.equal(g.projectiles[0].flaming,1)
  return match
}

test('flaming arrows only accept the selected preset, age, bows and target class',()=>{
  for(const [profile,preset] of [['EE',1],['AoC',3]])assert.equal(presetMatch(profile,preset,3).game.players[0].flaming,undefined)
  const {g,attack,unit}=setup(),p=g.players[0]
  for(const cmd of [{ids:[unit.id,7]},{target:27},{target:1}]){
    assert.equal(command(g,0,{...attack,...cmd}),'target')
    assert.equal(unit.order,null)
  }
  for(const [epoch,bow,object] of [[3,'bowman',726],[5,'composite-bow',729],[6,'longbow',733],[6,'crossbow',0],[7,'longbow',0]]){
    assert.equal(flamingBow({...p,epoch},{...unit,unit:bow}),object)
  }
  delete p.flaming
  assert.equal(command(g,0,attack),'target')
  assert.equal(command(g,0,{...attack,kind:undefined}),null)
  tick(g,1)
  assert.equal(g.projectiles,undefined)
})

test('flight and fire replay exactly, including stop after launch and rejection of forged flags',()=>{
  const {g,data,site,unit}=launch()
  const save=verify(data)
  for(const alter of [
    s=>delete s.game.players[0].flaming,
    s=>s.game.projectiles[0].flaming=2,
    s=>s.game.projectiles[0].unit='crossbow',
    s=>s.game.projectiles[0].owner=1,
    s=>s.game.projectiles[0].due++,
    s=>s.game.entities.find(e=>e.id===unit.id).order.flaming=0
  ]){
    const copy=structuredClone(save)
    alter(copy)
    assert.throws(()=>checkSave(copy))
  }
  send(data,{type:'stop',ids:[unit.id]})
  tick(g,unit.shot.flight-1)
  assert.equal(site.hp,site.maxHp)
  tick(g,1)
  assert.equal(site.burning,kernel.fire_clock()-1)
  const hp=site.hp
  verify(data)
  tick(g,30)
  assert.equal(site.burning,undefined)
  assert.ok(site.hp<hp)
  verify(data)
})

test('a failed ignition still deals arrow damage, protection and fire contact use the shared fire clock',()=>{
  for(const scenario of ['miss','temple','spread']){
    const {g,site,unit}=launch(scenario!=='miss')
    unit.order=null
    const neighbour={...site,id:g.nextId++,type:scenario==='temple'?'temple':'house',x:site.x+4}
    g.entities.push(neighbour)
    tick(g,unit.shot.flight)
    assert.ok(site.hp<site.maxHp)
    assert.equal(!!site.burning,scenario==='spread')
    assert.equal(neighbour.burning,undefined)
    tick(g,10)
    assert.equal(!!neighbour.burning,scenario==='spread')
  }
})

test('impact applies splash once and does not reset a burning or destroyed target',()=>{
  let tick=1
  while(tick<1000&&!kernel.flaming_ignites(42,tick,3,4))tick++
  assert.ok(tick<1000)
  function apply(hp,points,divisor,arrow=true,burning=false,kind=1){
    const ptr=kernel.impact_apply(hp,points,divisor,arrow,burning,kind,42,tick,3,4)
    return ptr?[...new Uint32Array(kernel.memory.buffer,ptr,2)]:null
  }
  assert.equal(apply(65,0,1),null)
  assert.equal(apply(65,30,0),null)
  assert.deepEqual(apply(65,31,2,false),[49,0])
  assert.deepEqual(apply(65,31,1),[34,kernel.fire_clock()])
  assert.deepEqual(apply(65,31,1,true,true),[34,0])
  assert.deepEqual(apply(65,31,1,true,false,3),[34,0])
  assert.deepEqual(apply(31,31,1),[0,0])
})
