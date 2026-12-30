import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,step} from '../src/sim.js'
import {equip} from '../src/army.js'
import {updateVision} from '../src/visibility.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {cavalryById} from '../web/stable.js'
import {catalogue} from '../web/army.js'

const loss=e=>e.maxHp-e.hp

function encounter(profile,seats=2){
  const game=createGame(seats,{profile,startEpoch:4,stock:'deathmatch'})
  const units=(type,owner)=>game.entities.filter(e=>e.type===type&&e.owner===owner)
  const [elephant,friend]=units('soldier',0)
  equip(elephant,cavalryById.get('war-elephant'))
  Object.assign(elephant,{x:-25,z:20})
  const place=(e,dx,dz=0)=>Object.assign(e,{x:elephant.x+dx,z:elephant.z+dz})
  const [main,close,edge,out]=units('villager',1)
  place(main,.55)
  place(close,-.77,-.77)
  place(edge,-1.099)
  place(out,1.101)
  place(friend,.3,.3)
  const attack={type:'attack',ids:[elephant.id],target:main.id}
  return {game,units,elephant,friend,place,main,close,edge,out,attack}
}

function start(game,cmd){
  const fog=updateVision(game)
  const data={version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  step(game)
  data.fog=updateVision(game,fog)
  return data
}

for(const profile of ['EE','AoC']){
  for(const automatic of [false,true]){
    test(profile+' '+(automatic?'automatic':'ordered')+' trample hits once per swing within 1.1 of the elephant',()=>{
      const {game,elephant,friend,main,close,edge,out,attack}=encounter(profile)
      assert.equal(game.stable,3)
      const data=start(game,automatic?{type:'behaviour',ids:[elephant.id],kind:'stand'}:attack)
      assert.equal(elephant.cooldown,4)
      const losses=()=>[main,close,edge,out,friend,elephant].map(loss)
      assert.deepEqual(losses(),[23,23,23,0,0,0])
      const restored=JSON.parse(JSON.stringify(data))
      checkSave(restored)
      const forged=structuredClone(restored)
      forged.game.stable=2
      assert.throws(()=>checkSave(forged),IncompatibleSave)
      for(let tick=2;tick<=5;tick++){
        step(game)
        step(restored.game)
        assert.equal(checksum(game),checksum(restored.game))
        const points=tick===5?46:23
        assert.deepEqual(losses(),[points,points,points,0,0,0])
      }
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    })
  }

  test(profile+' allied soldiers suffer trample but only enemies retaliate',()=>{
    const {game,units,elephant,friend,place,attack}=encounter(profile,3)
    game.teams=[0,1,0]
    const enemy=place(units('soldier',1)[0],.8)
    const ally=place(units('soldier',2)[0],-.8)
    enemy.cooldown=ally.cooldown=10
    assert.equal(command(game,0,{...attack,target:ally.id}),'target')
    assert.equal(command(game,0,attack),null)
    step(game)
    assert.deepEqual([friend,ally,enemy].map(loss),[0,23,23])
    assert.equal(ally.order,null)
    assert.equal(enemy.order?.target,elephant.id)
  })

  test(profile+' trample applies armor, morale and building modifiers per center and skips plans and dead units',()=>{
    const {game,units,place,close,attack}=encounter(profile)
    close.morale=2
    const [armored,dead]=units('soldier',1)
    equip(armored,[...catalogue(profile).byId.values()].find(u=>u.object===104))
    place(armored,.8)
    place(dead,-.8)
    dead.hp=0
    const barracks=place(units('barracks',1)[0],.9)
    const town=place(units('town',1)[0],1.101)
    const plan=place({...barracks,id:game.nextId++,planned:true,buildLeft:10},-.9)
    game.entities.push(plan)
    assert.equal(command(game,0,attack),null)
    step(game)
    assert.deepEqual([armored,close,barracks,town,plan].map(loss),[19,18,34,0,0])
    assert.equal(dead.hp,0)
    assert.equal(dead.order,null)
  })

  for(const version of [1,2]){
    test(profile+' stable revision '+version+' retains single-target elephant hits on load and replay',()=>{
      const {game,main,close,edge,attack}=encounter(profile)
      game.stable=version
      const data=start(game,attack)
      checkSave(data)
      assert.deepEqual([main,close,edge].map(loss),[23,0,0])
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    })
  }
}
