import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {updateVision,playerView,canTarget} from '../src/visibility.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {moraleFor,moraleZones} from '../web/morale.js'

const run=(game,n)=>{while(n-->0)step(game)}
function setup(profile){
  const game=createGame(2,{profile,startEpoch:3,stock:'deathmatch'})
  for(const [owner,id,kind] of [[0,1,'sargon'],[1,25,'gilgamesh']])
    assert.equal(command(game,owner,{type:'train',ids:[id],kind}),null)
  run(game,320)
  const hero=game.entities.find(e=>e.unit==='sargon')
  const warrior=game.entities.find(e=>e.unit==='gilgamesh')
  const at=id=>game.entities.find(e=>e.id===id)
  const target=at(27),ally=at(3)
  Object.assign(hero,{x:-10,z:8})
  Object.assign(target,{x:-3,z:8})
  Object.assign(ally,{x:-3,z:9})
  Object.assign(warrior,{x:5,z:8})
  Object.assign(at(28),{x:5,z:8.1})
  const cmd={type:'cry',ids:[hero.id],target:target.id}
  return {game,hero,warrior,target,ally,cmd,at}
}
for(const profile of ['EE','AoC']){
  test(profile+' targeted cry suppresses warrior morale, changes hits and expires on the same tick in replay',()=>{
    const {game,hero,warrior,target,ally,cmd,at}=setup(profile)
    const fog=updateVision(game),data={game,version:1,seats:['a','b'],fog,replay:recordFrom(game,fog)}
    const level=()=>moraleFor(moraleZones(game.entities),target)
    assert.equal(level(),2)
    assert.ok(canTarget(game,fog[0],cmd,0))
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,1,cmd)
    assert.equal(command(game,0,cmd),'recovering')
    run(game,4)
    assert.equal(level(),2)
    checkSave(data)
    for(const change of [h=>h.cryWait++,h=>h.order.left=0,h=>h.order.target=h.id]){
      const altered=structuredClone(data)
      change(altered.game.entities.find(e=>e.unit==='sargon'))
      assert.throws(()=>checkSave(altered),IncompatibleSave)
    }
    const restored=structuredClone(game)
    step(restored)
    step(game)
    assert.equal(checksum(restored),checksum(game))
    assert.equal(target.shaken,50)
    assert.equal(warrior.shaken,50)
    assert.equal(at(28).shaken,undefined)
    assert.equal(ally.shaken,undefined)
    assert.equal(level(),0)
    const enemyView=playerView(game,1,updateVision(game)[1])
    assert.equal(enemyView.entities.find(e=>e.id===hero.id).cryWait,undefined)
    assert.equal(playerView(game,0,fog[0]).entities.find(e=>e.id===target.id).shaken,50)
    function damage(shaken){
      const copy=structuredClone(game),victim=copy.entities.find(e=>e.id===target.id)
      if(!shaken)delete victim.shaken
      const attacker=copy.entities.find(e=>e.id===7)
      Object.assign(attacker,{x:-3.3,z:8})
      assert.equal(command(copy,0,{type:'attack',ids:[7],target:target.id}),null)
      step(copy)
      return target.hp-victim.hp
    }
    assert.deepEqual([damage(false),damage(true)],[12,15])
    run(game,49)
    assert.equal(target.shaken,1)
    checkSave(data)
    step(game)
    assert.equal(level(),2)
    assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
    run(game,49)
    assert.equal(command(game,0,cmd),'recovering')
    step(game)
    assert.equal(command(game,0,cmd),null)
  })
}

test('invalid targets, fog, interruption, legacy versions and recovery',()=>{
  const {game,hero,target,cmd}=setup('EE')
  game.heroes=3
  assert.equal(command(game,0,cmd),'invalid')
  game.heroes=4
  for(const id of [3,25,999])assert.equal(command(game,0,{...cmd,target:id}),'cryTarget')
  assert.equal(command(game,0,{...cmd,ids:[7]}),'invalid')
  assert.equal(hero.cryWait,undefined)
  assert.equal(command(game,0,cmd),null)
  target.z=-22
  const fog=updateVision(game)
  assert.equal(canTarget(game,fog[0],cmd,0),false)
  assert.equal(hero.order,null)
  target.z=8
  run(game,105)
  assert.equal(command(game,0,cmd),null)
  target.x=-1
  step(game)
  assert.equal(hero.order,null)
  target.x=-3
  run(game,104)
  assert.equal(command(game,0,cmd),null)
  assert.equal(command(game,0,{type:'stop',ids:[hero.id]}),null)
  run(game,5)
  assert.equal(target.shaken,undefined)
})

test('hospital and strategist use the greater simultaneous treatment in v4 and retain v3 replay behaviour',()=>{
  for(const revision of [3,4]){
    const {game,hero,ally}=setup('EE')
    game.heroes=revision
    Object.assign(ally,{x:hero.x+1,z:hero.z,hp:10})
    game.entities.push({type:'hospital',owner:0,x:ally.x,z:ally.z,hp:2000,maxHp:2000,id:game.nextId++,queue:[]})
    run(game,10)
    assert.equal(ally.hp,revision===3?37:35)
  }
})

test('embarked passengers age cry and shaken timers without being newly shaken',()=>{
  const {game,hero,target,cmd}=setup('EE')
  const ferry={id:game.nextId++,type:'boat',transport:true,owner:1,x:target.x,z:target.z,hp:150,maxHp:150,order:null,
    passengers:[{id:game.nextId++,type:'soldier',unit:'sargon',owner:1,hp:900,maxHp:900,cryWait:5,shaken:5}]}
  game.entities.push(ferry)
  assert.equal(command(game,0,cmd),null)
  run(game,5)
  assert.equal(target.shaken,50)
  assert.equal(ferry.passengers[0].cryWait,undefined)
  assert.equal(ferry.passengers[0].shaken,undefined)
})
