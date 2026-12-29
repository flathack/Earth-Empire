import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum,checkpoint} from '../src/replay.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {updateVision,playerView} from '../src/visibility.js'

function field(profile='EE'){
  const game=createGame(2,{profile,mapType:'plains',seed:42})
  const soldier=game.entities.find(e=>e.type==='soldier'&&e.owner===0)
  const enemy=game.entities.find(e=>e.type==='villager'&&e.owner===1)
  Object.assign(soldier,{x:0,z:0})
  Object.assign(enemy,{x:7,z:0})
  game.entities=[soldier,enemy]
  const set=kind=>command(game,0,{type:'behaviour',ids:[soldier.id],kind})
  return {game,soldier,enemy,set}
}
function advance(game,n){while(n--)step(game)}

test('behaviour requires movement 8, valid mode and exclusively own soldiers',()=>{
  const {game,soldier,enemy,set}=field()
  game.movement=7
  assert.equal(set('stand'),'invalid')
  game.movement=8
  assert.equal(set('fake'),'invalid')
  assert.equal(command(game,0,{type:'behaviour',kind:'guard',ids:[soldier.id,enemy.id]}),'ownership')
  enemy.owner=0
  assert.equal(command(game,0,{type:'behaviour',kind:'guard',ids:[soldier.id,enemy.id]}),'unit')
  assert.equal(soldier.behaviour,undefined)
})

for(const profile of ['EE','AoC']){
  test(profile+' stand ground fires without walking and resumes after ordered movement',()=>{
    const {game,soldier,enemy,set}=field(profile)
    assert.equal(set('stand'),null)
    advance(game,8)
    assert.equal(soldier.x,0)
    assert.equal(enemy.hp,enemy.maxHp)
    enemy.x=1
    step(game)
    assert.ok(enemy.hp<enemy.maxHp)
    assert.equal(soldier.x,0)
    assert.equal(command(game,0,{type:'move',ids:[soldier.id],x:-5,z:0}),null)
    advance(game,20)
    assert.equal(soldier.behaviour,'stand')
    assert.ok(Math.abs(soldier.x+5)<.01)
  })

  test(profile+' scout retreats after damage, attacks on command and can revert',()=>{
    const {game,soldier,enemy,set}=field(profile)
    enemy.x=1
    assert.equal(set('scout'),null)
    advance(game,4)
    assert.equal(enemy.hp,enemy.maxHp)
    assert.equal(command(game,1,{type:'attack',ids:[enemy.id],target:soldier.id}),null)
    step(game)
    assert.ok(soldier.order.x<0)
    enemy.order=null
    advance(game,17)
    assert.ok(soldier.x< -5)
    assert.equal(command(game,0,{type:'attack',ids:[soldier.id],target:enemy.id}),null)
    advance(game,19)
    assert.ok(enemy.hp<enemy.maxHp)
    assert.equal(set('retaliate'),null)
    assert.equal(soldier.behaviour,undefined)
  })

  test(profile+' guard returns, aggressive locks onto a visible enemy, stops on losing personal sight',()=>{
    const {game,soldier,enemy,set}=field(profile)
    assert.equal(set('guard'),null)
    advance(game,10)
    assert.ok(soldier.x>4)
    enemy.x=13
    advance(game,12)
    assert.ok(soldier.x<.011)
    enemy.x=7
    assert.equal(set('aggressive'),null)
    advance(game,10)
    enemy.x=13
    const decoy={...enemy,id:game.nextId++,x:5}
    game.entities.push(decoy)
    step(game)
    assert.equal(soldier.order.target,enemy.id)
    assert.ok(soldier.x>4.5)
    const seen=playerView(game,1,updateVision(game)[1]).entities.find(e=>e.id===soldier.id)
    assert.ok(seen&&!('behaviour' in seen)&&!('order' in seen))
    enemy.x=30
    decoy.x=31
    const x=soldier.x
    advance(game,3)
    assert.equal(soldier.order,null)
    assert.equal(soldier.x,x)
  })

  test(profile+' guard and formation survive saves and replay without mutating earlier snapshots',()=>{
    const {game,soldier,enemy}=field(profile)
    game.entities.push({...enemy,id:game.nextId++,x:40})
    const data={version:1,seats:['a','b'],game,fog:updateVision(game)}
    data.replay=recordFrom(game,data.fog)
    for(const [type,kind] of [['formation','long'],['behaviour','guard']]){
      const cmd={type,kind,ids:[soldier.id]}
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    for(let i=0;i<105;i++){
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
    const save=JSON.parse(JSON.stringify(encodeMatch(data)))
    checkSave({...save.payload,format:save.format})
    assert.equal(checksum(replay(save.payload.replay,game.tick)),checksum(game))
    assert.equal(soldier.formation,'long')
    soldier.behaviour='invalid'
    assert.throws(()=>checkSave(data),/Verhalten|verhalten/)
  })
}

for(const profile of ['EE','AoC'])test(profile+' a tower makes a scout retreat without taking control of a stationary defender',()=>{
  const game=createGame(2,{profile,startEpoch:3,stock:'deathmatch'})
  const ids=[3,4,5,6]
  assert.equal(command(game,0,{type:'build',kind:'tower',ids,x:-23.8372,z:9.8837}),null)
  const tower=game.entities.at(-1)
  advance(game,300)
  assert.equal(tower.buildLeft,0)
  const unit=game.entities.find(e=>e.type==='soldier'&&e.owner===1)
  const start={x:tower.x,z:tower.z+8}
  Object.assign(unit,start)
  const choose=kind=>command(game,1,{type:'behaviour',kind,ids:[unit.id]})
  assert.equal(choose('scout'),null)
  const hp=unit.hp
  advance(game,10)
  assert.ok(unit.hp<hp&&unit.z>start.z)
  assert.equal(choose('stand'),null)
  Object.assign(unit,start)
  const wounded=unit.hp
  advance(game,10)
  assert.ok(unit.hp<wounded)
  assert.deepEqual([unit.x,unit.z],[start.x,start.z])
  assert.equal(choose('aggressive'),null)
  step(game)
  assert.ok(unit.order?.target!==undefined)
  checkSave({version:1,seats:['a','b'],game})
})
