import test from 'node:test'
import assert from 'node:assert/strict'
import {presetMatch,tick,send,verify} from './preset-match.mjs'
import {command,hostile} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {updateVision,canTarget,broadcastViews,playerView} from '../src/visibility.js'
import {camouflageUnit,camouflageStatus} from '../web/camouflage.js'
import {catalogue} from '../web/army.js'
import {concealed} from '../src/emissaries.js'
import {chooseContact,contactIndex} from '../src/behaviour.js'
import {equip} from '../src/army.js'
import {board} from '../src/transport.js'

const match=()=>presetMatch('AoC',9,7)
const shooter=g=>g.entities.find(e=>e.owner===0&&e.type==='soldier')
const enemy=g=>g.entities.find(e=>e.owner===1&&e.type==='soldier')

test('seven linked groups cover 37 playable units, not mounted archers or every siege weapon',()=>{
  const units=[...catalogue('AoC').byId.keys()].filter(unit=>camouflageUnit({type:'soldier',unit}))
  assert.equal(units.length,37)
  for(const id of ['rock-thrower','bowman','arquebus','watchman','grenade-launcher','paladin','at-57'])assert.ok(units.includes(id))
  for(const id of ['cavalry-archer','chariot-archer','elephant-archer','ram','siege-tower','ballista','flamethrower'])assert.ok(!units.includes(id))
})

test('only new free AoC games with this power start the idle clock, including through replay',()=>{
  for(const [profile,preset,legacy] of [['EE',9],['AoC',8],['AoC',9,true],['AoC',9]]){
    const data=presetMatch(profile,preset,7),g=data.game,u=shooter(g)
    const active=profile==='AoC'&&preset===9&&!legacy
    if(legacy){
      delete g.players[0].camouflage
      delete data.replay.initial.game.players[0].camouflage
    }
    tick(g,99)
    assert.equal(u.cover,active?99:undefined)
    assert.equal(concealed(g,1,u),false)
    tick(g,1)
    assert.equal(concealed(g,1,u),active)
    assert.equal(enemy(g).cover,undefined)
    verify(data)
    if(!active)continue
    assert.equal(camouflageStatus('de',u),'Getarnt')
    send(data,{type:'move',ids:[u.id],x:-5,z:8})
    tick(g,1)
    assert.equal(camouflageStatus('en',u),'Breaking cover')
    send(data,{type:'stop',ids:[u.id]})
    tick(g,3)
    assert.equal(u.cover,104)
    verify(data)
    tick(g,1)
    assert.equal(u.cover,undefined)
    tick(g,100)
    assert.equal(u.cover,100)
    verify(data)
  }
})

test('guard at rest cloaks, a shot breaks cover even if the target dies immediately',()=>{
  const g=match().game,u=shooter(g),v=enemy(g)
  u.behaviour='guard'
  tick(g,100)
  assert.equal(u.cover,100)
  Object.assign(v,{x:u.x+3,z:u.z,hp:1})
  tick(g,1)
  assert.equal(u.shot?.tick,g.tick)
  assert.equal(u.cover,101)
  tick(g,4)
  assert.equal(u.cover,undefined)
})

test('detection uses live distances in both visibility modes and filters aim, enemies and automatic fire',()=>{
  for(const exact of [false,true]){
    const g=match().game,u=shooter(g),v=enemy(g)
    if(exact)g.contactVision=1
    tick(g,100)
    g.entities=[u,v]
    const attack={type:'attack',ids:[v.id],target:u.id}
    for(const dx of [3,2,2.001,1.9]){
      Object.assign(v,{x:u.x+dx,z:u.z})
      const seen=dx<=2
      v.shot={tick:g.tick,target:u.id}
      v.order={type:'move',x:u.x,z:u.z,engage:true,target:u.id}
      const fog=updateVision(g),batch=broadcastViews(g)
      assert.equal(canTarget(g,fog[1],attack,1),seen)
      assert.equal(chooseContact(g,v,6,hostile,()=>true)?.target,seen?u:undefined)
      const view=batch(1,fog[1])
      assert.deepEqual(view,playerView(g,1,fog[1]))
      const contact=view.entities.find(e=>e.id===u.id)
      assert.equal(!!contact,seen)
      assert.equal(contact?.cover,undefined)
      const own=view.entities.find(e=>e.id===v.id)
      assert.equal(own.shot?.target,seen?u.id:undefined)
      assert.equal(own.order.target,seen?u.id:undefined)
      assert.equal(batch(0,fog[0]).entities.find(e=>e.id===u.id).cover,100)
      assert.equal(command(g,1,attack),seen?null:'target')
    }
  }
})

test('boarding, upgrades and conversion reset concealment',()=>{
  const g=match().game,u=shooter(g)
  tick(g,100)
  const ship={id:g.nextId++,type:'boat',owner:0,transport:true,passengers:[],hp:120,x:-10,z:2}
  Object.assign(u,{x:-10,z:4.2})
  g.entities.push(ship)
  assert.equal(board(g,[u],ship),null)
  assert.equal(ship.passengers[0].cover,undefined)
  const second=shooter(g)
  equip(second,catalogue('AoC').byId.get('musketeer'))
  assert.equal(second.cover,undefined)
  tick(g,100)
  const priest={type:'priest',x:second.x+1,z:second.z,hp:100,owner:1,id:g.nextId++,cooldown:0}
  g.entities.push(priest)
  assert.equal(command(g,1,{type:'convert',ids:[priest.id],target:second.id}),null)
  tick(g,priest.order.left)
  assert.equal(second.owner,1)
  assert.equal(second.cover,undefined)
})

test('invalid clocks and cross-profile activation are rejected before restore',()=>{
  const data=match()
  tick(data.game,100)
  const saved=verify(data)
  for(const edit of [s=>delete s.game.players[0].camouflage,s=>s.game.players[1].camouflage=1,
    s=>shooter(s.replay.initial.game).cover=1,s=>enemy(s.game).cover=99,
    ...[0,-1,1.5,101,105,2**32+1,'1'].map(n=>s=>shooter(s.game).cover=n)]){
    const copy=structuredClone(saved)
    edit(copy)
    assert.throws(()=>checkSave(copy),IncompatibleSave)
  }
})

test('attack-move shares misses for one seat only and rechecks movement, spawns and foundations',()=>{
  const g=match().game,u=shooter(g),v=enemy(g)
  g.players.push(structuredClone(g.players[1]))
  g.roles=['human','human','human']
  g.diplomacy=1
  g.stances=[0,0,0]
  Object.assign(u,{x:0,z:0,cover:100})
  Object.assign(v,{x:4,z:0,order:{type:'move',x:0,z:0,engage:true}})
  const third={...v,owner:2,id:99,x:-2}
  const detector={id:100,type:'villager',owner:1,x:8,z:0,hp:10}
  const site={id:101,type:'house',owner:1,x:1,z:0,hp:1,planned:true}
  const index=contactIndex()
  const pick=e=>chooseContact(g,e,8,hostile,target=>target===u,index)?.target
  g.entities=[v,u,third,detector,site]
  assert.equal(pick(v),undefined)
  assert.equal(pick(third),u)
  detector.x=2
  index.moved(detector)
  assert.equal(pick(v),u)
  detector.hp=0
  assert.equal(pick(v),undefined)
  delete site.planned
  index.moved(site)
  assert.equal(pick(v),u)
  site.hp=0
  assert.equal(pick(v),undefined)
  g.entities.push({...detector,id:102,hp:1})
  assert.equal(pick(v),u)
  g.entities.at(-1).hp=0
  assert.equal(pick(v),undefined)
  delete u.cover
  index.invalidate()
  assert.equal(pick(v),u)
})
