import test from 'node:test'
import {volcanoImpact} from '../web/faith.js'
import assert from 'node:assert/strict'
import {presetMatch,send,tick,verify} from './preset-match.mjs'
import {command,hostile} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {broadcastViews,canTarget,playerView,updateVision} from '../src/visibility.js'
import {concealed} from '../src/emissaries.js'
import {chooseContact} from '../src/behaviour.js'
import {defend} from '../src/forts.js'

function field(profile='AoC',preset=15){
  const g=presetMatch(profile,preset,3).game
  const caster={type:'priest',x:0,z:0,id:g.nextId++,hp:110,maxHp:110,owner:0,cooldown:0}
  const guard=g.entities.find(e=>e.owner===1&&e.type==='soldier')
  Object.assign(guard,{x:4,z:0})
  g.entities=[caster,guard]
  return {g,caster,guard,attack:{type:'attack',ids:[guard.id],target:caster.id}}
}

test('Emissaries share detection with allies, not opponents, even on revealed terrain',()=>{
  for(const exact of [false,true])for(const [profile,preset,hidden] of [['EE',15,false],['AoC',14,false],['AoC',15,true]]){
    const {g,caster,guard,attack}=field(profile,preset)
    if(exact)g.contactVision=1
    for(const x of [4,2,2.001]){
      guard.x=x
      const fog=updateVision(g,[],true),batch=broadcastViews(g)
      const seen=!hidden||x<=2
      assert.equal(canTarget(g,fog[1],attack,1),seen)
      assert.equal(canTarget(g,fog[1],attack),seen)
      assert.ok(batch(0,fog[0]).entities.some(e=>e.id===caster.id))
      const view=batch(1,fog[1])
      assert.equal(view.entities.some(e=>e.id===caster.id),seen)
      assert.equal(view.players[0],null)
      assert.deepEqual(view,playerView(g,1,fog[1]))
      assert.equal(command(g,1,attack),seen?null:'target')
      if(!seen)assert.equal(guard.order,null)
    }
    caster.type='prophet'
    assert.ok(!concealed(g,1,caster))
    caster.type='priest'
    g.diplomacy=1
    g.stances=[2,1]
    assert.ok(!concealed(g,1,caster))
    g.stances=[0,1]
    assert.equal(concealed(g,1,caster),hidden)
  }
})

test('towers and attack moves skip hidden priests, then switch to closer detected contacts',()=>{
  const {g,caster,guard}=field()
  const tower={id:g.nextId++,type:'tower',owner:1,x:4,z:1,hp:900}
  const other={id:g.nextId++,type:'villager',owner:0,x:10,z:0,hp:100}
  g.entities.push(tower,other)
  guard.order={type:'move',engage:true,x:0,z:0}
  const pick=()=>chooseContact(g,guard,9,hostile,()=>true)?.target
  assert.equal(pick(),other)
  defend(g,tower,hostile,()=>{})
  assert.equal(tower.shot.target,other.id)
  guard.x=2
  tower.cooldown=0
  assert.equal(pick(),caster)
  defend(g,tower,hostile,()=>{})
  assert.equal(tower.shot.target,caster.id)
  guard.hp=0
  assert.ok(concealed(g,1,caster))
})

test('a cloaked priest converts in sight, while university protection still applies',()=>{
  const {g,caster,guard}=field()
  const university={type:'university',owner:1,x:6,z:0,hp:100,id:g.nextId++}
  g.entities.push(university)
  const convert={type:'convert',ids:[caster.id],target:guard.id}
  assert.ok(command(g,0,convert))
  g.entities.pop()
  assert.equal(command(g,0,convert),null)
  assert.ok(concealed(g,1,caster))
  tick(g,caster.order.left)
  assert.equal(guard.owner,0)
})

test('new and legacy priest training replay identically to their own save and reject forged activation',()=>{
  for(const legacy of [true,false]){
    const data=presetMatch('AoC',15,3),g=data.game
    if(legacy){
      delete g.players[0].emissaries
      delete data.replay.initial.game.players[0].emissaries
    }
    send(data,{type:'build',ids:[3],kind:'temple',x:-10.125,z:8.25})
    tick(g,300)
    send(data,{type:'train',ids:[g.entities.at(-1).id],kind:'priest'})
    tick(g,90)
    const saved=verify(data)
    assert.equal(saved.game.entities.at(-1).type,'priest')
    assert.equal(concealed(saved.game,1,saved.game.entities.at(-1)),!legacy)
    for(const snapshot of [saved.game,saved.replay.initial.game]){
      const old=snapshot.players[0].emissaries
      snapshot.players[0].emissaries=legacy?1:undefined
      assert.throws(()=>checkSave(saved),IncompatibleSave)
      snapshot.players[0].emissaries=old
    }
    for(const snapshot of [saved.game,saved.replay.initial.game])snapshot.players[1].emissaries=1
    assert.throws(()=>checkSave(saved),IncompatibleSave)
  }
})

test('area damage hits a hidden priest even after a targeted spell lost its contact',()=>{
  const {g,caster,guard}=field()
  const fieldEffect={owner:1,x:-9,z:9,kind:'volcano',left:1,next:g.tick+1}
  g.disasters=[fieldEffect]
  Object.assign(caster,volcanoImpact(g.settings,fieldEffect))
  Object.assign(guard,{type:'prophet',x:caster.x+4,z:caster.z,power:100,
    order:{type:'invoke',kind:'plague',target:caster.id,left:1}})
  assert.ok(concealed(g,1,caster))
  tick(g,1)
  assert.equal(guard.order,null)
  assert.equal(caster.affliction,undefined)
  assert.equal(caster.hp,86)
})

test('observer sees the public priest and allied proximity is shared only reciprocally',()=>{
  const {g,caster,guard}=field()
  g.players.push(structuredClone(g.players[1]))
  g.roles=['human','computer','observer']
  g.diplomacy=1
  g.stances=[0,4,2]
  const scout={...guard,id:g.nextId++,owner:2,x:1}
  g.entities.push(scout)
  const fog=updateVision(g)
  const view=i=>playerView(g,i,fog[i]).entities.find(e=>e.id===caster.id)
  assert.ok(view(2))
  assert.equal(view(2).order,undefined)
  assert.equal(view(1),undefined)
  g.roles[2]='human'
  assert.ok(view(1))
  g.stances[2]=0
  assert.equal(view(1),undefined)
})

test('shared temple research applies to emissaries, the final ordinary priest stage does not',()=>{
  for(const [epoch,stage,allowed] of [[2,1,true],[6,2,true],[9,3,true],[12,4,true],[15,5,false]]){
    const data=presetMatch('AoC',15,epoch),g=data.game,p=g.players[0]
    send(data,{type:'build',ids:[3],kind:'temple',x:-10.125,z:8.25})
    tick(g,300)
    const ids=[g.entities.at(-1).id]
    send(data,{type:'train',ids,kind:'priest'})
    tick(g,90)
    const first=g.entities.at(-1)
    assert.equal(first.type,'priest')
    const research={type:'research',ids,kind:'priestHp'+stage}
    if(allowed){
      send(data,research)
      tick(g,30)
    }else{
      const gold=p.gold
      assert.equal(command(g,0,research),'epoch')
      assert.equal(p.gold,gold)
      const saved=verify(data)
      saved.game.players[0].tech.push('priestHp5')
      assert.throws(()=>checkSave(saved),IncompatibleSave)
      const forged=verify(data)
      forged.replay.orders.at(-1).cmd=research
      assert.throws(()=>checkSave(forged),IncompatibleSave)
    }
    const hp=100+10*Math.min(stage,4)
    assert.equal(first.maxHp,hp)
    send(data,{type:'train',ids,kind:'priest'})
    tick(g,90)
    assert.equal(g.entities.at(-1).maxHp,hp)
    verify(data)
  }
})

test('plague hides its target as soon as the last nearby scout leaves an emissary',()=>{
  const {g,caster,guard}=field()
  const prophet={id:g.nextId++,type:'prophet',owner:1,x:6,z:0,hp:150,maxHp:150,power:100,cooldown:0}
  g.entities.push(prophet)
  guard.x=2
  const fog=updateVision(g)
  const cast={type:'invoke',kind:'plague',target:caster.id,ids:[prophet.id]}
  assert.equal(canTarget(g,fog[1],cast,1),true)
  assert.equal(command(g,1,cast),null)
  const order=()=>broadcastViews(g)(1,fog[1]).entities.find(e=>e.id===prophet.id).order
  assert.equal(order().target,caster.id)
  guard.x=2.001
  assert.equal(order(),null)
  assert.equal(prophet.order.target,caster.id)
  updateVision(g,fog)
  assert.equal(prophet.order,null)
})
