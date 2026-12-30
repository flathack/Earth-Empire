import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {population} from '../web/population.js'
import {civilianTraining} from '../web/civilizations.js'

function setup(profile){
  const game=createGame(2,{profile,startEpoch:4,stock:'deathmatch'})
  const town=game.entities.find(e=>e.type==='town'&&e.owner===0)
  const ids=[town.id]
  const batch={type:'trainFive',version:1,ids,kind:'villager'}
  const remove={type:'dequeue',version:1,ids,kind:'villager',unit:null,index:0,length:5}
  return {game,town,p:game.players[0],batch,remove}
}

for(const profile of ['EE','AoC']){
  test(profile+' trainFive charges only affordable entries and stops at eight slots',()=>{
    for(const [budget,count,error] of [[2,2,'resources'],[12,8,'queue']]){
      const {game,town,p,batch}=setup(profile)
      const {food}=civilianTraining(p,'villager').price
      p.food=budget*food+0.25
      assert.equal(command(game,0,batch),null)
      assert.equal(town.queue.length,Math.min(5,count))
      if(count>5)assert.equal(command(game,0,batch),null)
      assert.equal(command(game,0,batch),error)
      assert.deepEqual([town.queue.length,population(game,0).reserved,p.food],[count,count,(budget-count)*food+0.25])
    }
  })

  test(profile+' stale, foreign and malformed queue edits leave the game untouched',()=>{
    const {game,town,p,batch,remove}=setup(profile)
    const reject=(cmd,owner=0)=>{
      const before=checksum(game)
      assert.ok(command(game,owner,cmd))
      assert.equal(checksum(game),before)
    }
    reject(batch,1)
    reject({...batch,version:2})
    assert.equal(command(game,0,batch),null)
    step(game)
    reject(remove,1)
    for(const patch of [{version:0},{index:-1},{index:5},{index:1.5},{index:'0'},
      {length:4},{length:6},{kind:'soldier'},{unit:'spearman'},{unit:undefined}])
      reject({...remove,...patch})
    const rest=structuredClone(town.queue.slice(1)),food=p.food
    assert.ok(town.queue[0].left<town.queue[0].total)
    assert.equal(command(game,0,remove),null)
    assert.deepEqual(town.queue,rest)
    assert.equal(p.food,food+civilianTraining(p,'villager').price.food)
    reject(remove)
    assert.equal(command(game,0,{type:'cancel',ids:batch.ids,kind:'villager'}),null)
    assert.equal(town.queue.length,3)
  })

  test(profile+' targeted hero refund preserves surrounding jobs, save and replay',()=>{
    const {game,town,p,batch,remove}=setup(profile)
    const fog=updateVision(game)
    const data={version:1,game,fog,seats:['a','b'],replay:recordFrom(game,fog)}
    function issue(cmd){
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    issue({type:'train',ids:batch.ids,kind:'villager'})
    const {food,iron}=p
    issue({type:'train',ids:batch.ids,kind:'hannibal'})
    issue(batch)
    step(game)
    const expected=structuredClone(town.queue)
    expected.splice(1,1)
    const edit={...remove,index:1,length:7,kind:'soldier',unit:'hannibal'}
    const before=checksum(game)
    assert.ok(command(game,0,{...edit,unit:'alexander'}))
    assert.equal(checksum(game),before)
    issue(edit)
    assert.deepEqual(town.queue,expected)
    assert.deepEqual([p.food,p.iron],[food-5*civilianTraining(p,'villager').price.food,iron])
    issue({...remove,index:3,length:6})
    const {payload,format}=encodeMatch(data)
    const saved=JSON.parse(JSON.stringify({...payload,format}))
    checkSave(saved)
    for(let i=0;i<60;i++){
      step(game)
      step(saved.game)
    }
    assert.equal(checksum(saved.game),checksum(game))
    assert.equal(checksum(replay(saved.replay,game.tick)),checksum(game))
    const forged=structuredClone(data.replay)
    forged.orders.at(-1).cmd.index=6
    assert.throws(()=>replay(forged,game.tick),/Invalid order/)
    for(const patch of [{index:6},{length:9},{version:2},{extra:true}]){
      const malformed=JSON.parse(JSON.stringify({...payload,format}))
      Object.assign(malformed.replay.orders.at(-1).cmd,patch)
      assert.throws(()=>checkSave(malformed),IncompatibleSave)
    }
    const damaged=JSON.parse(JSON.stringify({...payload,format}))
    damaged.game.entities.find(e=>e.id===town.id).queue[0].left++
    assert.throws(()=>checkSave(damaged),IncompatibleSave)
  })
}

test('a batch cannot reserve multiple heroes or share progress between jobs',()=>{
  const {game,town,batch}=setup('AoC')
  assert.equal(command(game,0,{...batch,kind:'hannibal'}),null)
  assert.equal(town.queue.length,1)
  assert.equal(command(game,0,batch),null)
  assert.equal(town.queue.length,6)
  assert.equal(new Set(town.queue).size,6)
})
