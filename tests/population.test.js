import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {population} from '../web/population.js'
import {updateVision,playerView} from '../src/visibility.js'

test('world limit is divided between all seats, independent of fog and reconnects',()=>{
  for(const [count,worldLimit,capacity] of [[4,800,200],[3,800,266],[8,100,12],[2,undefined,200]]){
    const game=createGame(count,{worldLimit})
    for(let i=0;i<count;i++){
      const expected={active:6,reserved:0,capacity,free:capacity-6}
      assert.deepEqual(population(game,i),expected)
      assert.deepEqual(population(playerView(game,i,updateVision(game)[i]),i),expected)
      assert.deepEqual(population(JSON.parse(JSON.stringify(game)),i),expected)
    }
  }
  for(const worldLimit of [1,-1,Infinity,0,800.1,'800',null])assert.throws(()=>createGame(2,{worldLimit}),RangeError)
})

test('queues reserve slots, cancellation and destroyed sites release them, graduation is neutral',()=>{
  const game=createGame(8,{worldLimit:100,stock:'deathmatch'})
  const [town,barracks]=game.entities
  const send=(site,type,kind)=>command(game,0,{type,kind,ids:[site.id]})
  for(let i=0;i<5;i++)assert.equal(send(town,'train','villager'),null)
  assert.equal(send(barracks,'train','soldier'),null)
  const before=structuredClone(game)
  assert.equal(send(town,'train','villager'),'population')
  assert.deepEqual(game,before)
  assert.equal(send(town,'cancel','villager'),null)
  assert.equal(population(game,0).free,1)
  assert.equal(send(barracks,'train','soldier'),null)
  barracks.hp=0
  step(game)
  assert.equal(population(game,0).free,2)
  for(let i=1;i<56;i++)step(game)
  assert.deepEqual(population(game,0),{active:7,reserved:3,capacity:12,free:2})
})

test('two-slot troops and their queues count twice, upgrades do not',()=>{
  const game=createGame()
  game.entities.find(e=>e.type==='soldier').unit='elephant-archer'
  game.entities[1].queue.push({kind:'soldier',unit:'chariot-archer'},{kind:'upgrade',unit:'cavalry-archer'})
  assert.deepEqual(population(game,0),{active:7,reserved:2,capacity:200,free:191})
})
