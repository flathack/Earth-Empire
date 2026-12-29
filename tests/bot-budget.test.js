import test from 'node:test'
import assert from 'node:assert/strict'
import {botCommands} from '../src/bot.js'
import {createGame,command} from '../src/sim.js'
import {updateVision,playerView} from '../src/visibility.js'

function setup(profile,count=5){
  const game=createGame(2,{profile,startEpoch:4,difficulty:'easy'})
  const own=type=>game.entities.filter(e=>e.owner===0&&e.type===type)
  const town=own('town')[0]
  function fill(type,n){
    while(own(type).length<n)game.entities.push({...structuredClone(own(type)[0]),id:game.nextId++})
  }
  fill('villager',6)
  fill('soldier',count)
  fill('barracks',2)
  Object.assign(game.players[0],{food:1200,wood:0,iron:625,gold:625})
  return {game,town,p:game.players[0]}
}

function purchases(game){
  const view=playerView(game,0,updateVision(game)[0])
  const orders=botCommands(view,0).filter(o=>['advance','train','upgrade'].includes(o.type))
  for(const order of orders)assert.equal(command(game,0,order),null)
  return orders.map(o=>o.type)
}

for(const profile of ['EE','AoC']){
  test(profile+' saves the missing food for the epoch once the guard is ready',()=>{
    const {game,p}=setup(profile)
    p.food--
    assert.deepEqual(purchases(game),[])
    p.food++
    assert.deepEqual(purchases(game),['advance'])
    p.food=60
    p.iron=60
    assert.deepEqual(purchases(game),['train','train'])
  })
  test(profile+' replaces a lost guard even while saving',()=>{
    const {game,p}=setup(profile,4)
    p.food--
    assert.deepEqual(purchases(game),['train'])
  })
  test(profile+' imminent raid spends the epoch budget on defence first',()=>{
    const {game,town}=setup(profile)
    const enemy=game.entities.find(e=>e.owner===1&&e.type==='soldier')
    enemy.x=town.x+3
    enemy.z=town.z
    assert.deepEqual(purchases(game),['train','train'])
  })
}

test('a remote soldier does not release the reserve, and surplus can still be spent',()=>{
  const {game,p,town}=setup('EE')
  const view=playerView(game,0,updateVision(game)[0])
  view.entities.push({type:'soldier',owner:1,id:game.nextId++,x:town.x+20,z:town.z})
  view.players[0].food--
  assert.ok(!botCommands(view,0).some(o=>o.type==='train'))
  p.food=1230
  p.iron=655
  town.queue.push({kind:'villager'})
  assert.deepEqual(purchases(game),['train'])
  assert.deepEqual([p.food,p.iron],[1200,625])
})

test('incomplete mineral supply keeps recruitment open instead of freezing a small army',()=>{
  const {game,p}=setup('AoC')
  p.gold=0
  assert.deepEqual(purchases(game),['train','train'])
})

for(const profile of ['EE','AoC'])for(const [difficulty,guard] of [['easy',5],['medium',6],['hard',9]]){
  test(profile+' '+difficulty+' identical reserves fund an advance or two defenders',()=>{
    const {game,town,p}=setup(profile,guard)
    game.settings.difficulty=difficulty
    const raid=structuredClone(game)
    const enemy=raid.entities.find(e=>e.owner===1&&e.type==='soldier')
    Object.assign(enemy,{x:town.x+3,z:town.z})
    const stores=p=>[p.food,p.wood,p.gold,p.iron]
    assert.deepEqual(stores(p),stores(raid.players[0]))
    assert.deepEqual(purchases(game),['advance'])
    assert.deepEqual(stores(p),[0,0,0,0])
    assert.deepEqual(purchases(raid),['train','train'])
    assert.deepEqual(stores(raid.players[0]),[1140,0,625,565])
  })
}

test('only current sight within the defence radius releases a fully funded reserve',()=>{
  const {game,town}=setup('EE')
  for(const [distance,remembered,first] of [[17,false,'train'],[17.001,false,'advance'],[3,true,'advance']]){
    const view=playerView(game,0,updateVision(game)[0])
    view.entities.push({type:'soldier',owner:1,id:game.nextId,x:town.x+distance,z:town.z,remembered})
    const purchase=botCommands(view,0).find(o=>['advance','train','upgrade'].includes(o.type))
    assert.equal(purchase.type,first)
  }
})
