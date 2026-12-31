import {sounds} from '../web/sound-events.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {concealed} from '../src/emissaries.js'
import {broadcastViews,canTarget,playerView,seesContact,updateVision} from '../src/visibility.js'
import {entitySight} from '../web/building-stats.js'
import {frigates} from '../web/navy.js'
import {hunters} from '../web/submarine.js'

function setup(){
  const target={id:10,type:'boat',owner:1,x:0,z:0,hp:1000,maxHp:1000,hunter:true,hunterLevel:0,
    order:{type:'move',x:20,z:0},cooldown:5,shot:{tick:7,target:11}}
  const scout={id:11,type:'boat',owner:0,x:1,z:0,hp:100,maxHp:100}
  const game={settings:{profile:'AoC'},tick:7,submarines:2,contactVision:1,
    players:[{},{},{},{},{}],roles:['human','human','computer','observer','closed'],
    teams:[1,2,1,3,4],entities:[target,scout]}
  const cmd={type:'attack',ids:[scout.id],target:target.id}
  return {game,target,scout,cmd}
}
const lookup=(view,id)=>view.entities.find(e=>e.id===id)

test('surface sight, Pharos and full exploration cannot share submerged contacts with humans or bots',()=>{
  const {game,target,scout,cmd}=setup()
  game.wonders=1
  game.settings.revealMap=true
  game.entities.push({...scout,id:12,type:'pharos'})
  assert.equal(seesContact(scout,target),false)
  const fog=updateVision(game,[],true),view=broadcastViews(game)
  for(const seat of [0,2,4]){
    assert.equal(lookup(view(seat,fog[seat]),target.id),undefined)
    assert.equal(canTarget(game,fog[seat],cmd,seat),false)
  }
  assert.deepEqual(lookup(view(1,fog[1]),target.id),target)
  const observed=lookup(view(3,fog[3]),target.id)
  assert.equal(observed.hunter,true)
  assert.equal(observed.hunterLevel,0)
  assert.equal(observed.cooldown,undefined)
  assert.equal(observed.order,undefined)
  assert.deepEqual(observed.shot,target.shot)
})

test('living allied detectors use the exact hull or tower radius on both river and large maps',()=>{
  const detectors=[
    ...frigates.map((_,frigateLevel)=>({warRaft:true,frigateLevel})),
    ...hunters.map((_,hunterLevel)=>({hunter:true,hunterLevel})),
    {type:'tower'}
  ]
  for(const generated of [false,true])for(const detector of detectors){
    const {game,target,scout,cmd}=setup()
    if(generated)Object.assign(game.settings,{mapType:'generated',terrainKind:1,mapSize:5,mapPlayers:2,seed:42})
    const sensor={...scout,...detector,id:12,owner:2}
    game.entities.push(sensor)
    const radius=entitySight(sensor)
    for(const delta of [0,0.001,-0.001]){
      sensor.x=radius+delta
      const seen=delta<=0
      assert.equal(seesContact(sensor,target,0,game.settings,game.forts,1),seen)
      assert.equal(concealed(game,0,target),!seen)
      const fog=updateVision(game),batch=broadcastViews(game)
      for(const seat of [0,2]){
        const view=batch(seat,fog[seat])
        assert.deepEqual(view,playerView(game,seat,fog[seat]))
        assert.equal(!!lookup(view,target.id),seen)
        assert.equal(canTarget(game,fog[seat],cmd,seat),seen)
      }
    }
  }
})

test('incomplete, dead, nonplaying and one-sided allies do not detect a hunter',()=>{
  const {game,target,scout}=setup()
  game.diplomacy=1
  game.stances=[5,2,4,8,16]
  const tower={...scout,id:12,type:'tower',owner:2}
  game.entities.push(tower)
  assert.equal(concealed(game,0,target),true)
  game.stances[2]=5
  assert.equal(concealed(game,0,target),false)
  for(const patch of [{buildLeft:1},{planned:true},{hp:0},{owner:3},{owner:1}]){
    game.entities[2]={...tower,...patch}
    assert.equal(concealed(game,0,target),true)
  }
})

test('losing sonar removes shots, attack and march targets even before the next fog update',()=>{
  for(const revision of [undefined,1]){
    const {game,target,scout,cmd}=setup()
    game.contactVision=revision
    const tower={...scout,id:12,type:'tower'}
    const soldier={...scout,id:13,type:'soldier',order:{type:'move',engage:true,x:5,z:7,target:target.id}}
    game.entities.push(tower,soldier)
    scout.order={type:'attack',target:target.id}
    scout.shot={tick:game.tick,target:target.id}
    const fog=updateVision(game)
    const before=playerView(game,0,fog[0])
    assert.deepEqual(lookup(before,scout.id).shot,scout.shot)
    assert.deepEqual(lookup(before,target.id).shot,target.shot)
    tower.hp=0
    assert.equal(canTarget(game,fog[0],cmd),false)
    const after=broadcastViews(game)(0,fog[0])
    assert.equal(lookup(after,target.id),undefined)
    assert.equal(lookup(after,scout.id).shot,undefined)
    assert.equal(lookup(after,scout.id).order,null)
    assert.equal(lookup(after,soldier.id).order.target,undefined)
    assert.equal(scout.order.target,target.id)
    assert.equal(soldier.order.target,target.id)
    const next=updateVision(game,fog)
    assert.equal(scout.order,null)
    assert.equal(lookup(playerView(game,0,next[0]),target.id),undefined)
    assert.ok(!next[0].known.some(e=>e.id===target.id))
  }
})

test('hunter scouting of surface boats uses its own hull sight even after restoring fog',()=>{
  for(const [level,hull] of hunters.entries()){
    const {game,target,scout}=setup()
    target.hunterLevel=level
    for(const offset of [0,0.01]){
      scout.x=hull.sight+offset
      const fog=structuredClone(updateVision(game))
      const packet=playerView(game,1,fog[1])
      assert.equal(!!lookup(packet,scout.id),offset===0)
      assert.equal(lookup(packet,target.id).shot?.target,offset===0?scout.id:undefined)
    }
  }
})

test('only detected hunters emit propeller and torpedo events in player views',()=>{
  const listener={x:0,z:0,distance:20,yaw:0}
  for(const [hunterLevel] of hunters.entries()){
    const {game,target,scout}=setup()
    game.tick=6
    target.hunterLevel=hunterLevel
    scout.warRaft=true
    scout.frigateLevel=5
    const frame=()=>playerView(game,0,updateVision(game)[0])
    const before=frame()
    game.tick=7
    const fired=frame()
    assert.deepEqual(sounds(before,fired,0,listener).map(s=>s.kind),['torpedo'])
    game.tick=8
    target.x=.5
    assert.deepEqual(sounds(fired,frame(),0,listener).map(s=>s.kind),['submarine'])
    target.shot.tick=8
    delete scout.warRaft
    delete scout.frigateLevel
    const lost=frame()
    assert.equal(lookup(lost,target.id),undefined)
    assert.deepEqual(sounds(fired,lost,0,listener),[])
  }
})

test('continental sonar reveals the scaled hull up to the exact bow-adjusted radius',()=>{
  const {game,target,scout}=setup()
  game.submarines=4
  target.ocean=true
  Object.assign(scout,{hunter:true,hunterLevel:2,ocean:true,x:15})
  assert.equal(entitySight(scout),15)
  assert.equal(concealed(game,0,target),false)
  const fog=updateVision(game)
  const contact=lookup(broadcastViews(game)(0,fog[0]),target.id)
  assert.equal(contact.ocean,true)
  assert.equal(contact.order,undefined)
  scout.x+=.001
  assert.equal(concealed(game,0,target),true)
  assert.equal(lookup(broadcastViews(game)(0,updateVision(game,fog)[0]),target.id),undefined)
})
