import test from 'node:test'
import assert from 'node:assert/strict'
import {botCommands} from '../src/bot.js'
import {command,createGame,step,withRoles} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {applyChoices} from '../src/civilizations.js'
import {presetChoice} from '../web/civilizations.js'
import {recordFrom,checksum,replay} from '../src/replay.js'
import {runComputers} from '../src/computers.js'

function match(gold,iron,food){
  const game=withRoles(createGame(2,{profile:'AoC',startEpoch:4,difficulty:'easy',civilizations:'preset'}),['human','computer'])
  applyChoices(game,[presetChoice('AoC',2),presetChoice('AoC',16)])
  const own=type=>game.entities.filter(e=>e.owner===1&&e.type===type)
  for(const [type,count] of [['villager',6],['soldier',5],['barracks',2]]){
    while(own(type).length<count)game.entities.push({...structuredClone(own(type)[0]),id:game.nextId++})
  }
  const p=game.players[1]
  Object.assign(p,{gold,iron,food,wood:0})
  return {game,p,own}
}

function decide(game){
  return botCommands(playerView(game,1,updateVision(game)[1],false),1)
}

function buy(game){
  const fog=updateVision(game),data={game,fog,replay:recordFrom(game,fog)}
  const purchases=orders=>orders.filter(o=>['train','advance','upgrade','research'].includes(o.type))
  const planned=purchases(decide(game))
  runComputers(data,command)
  assert.deepEqual(purchases(data.replay.orders.map(o=>o.cmd)),planned)
  step(game)
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  return planned.map(o=>o.kind??o.type)
}

test('AoC metallurgy AI pays for an age and two barracks in one tick without spending the gold twice',()=>{
  for(const [gold,orders,remainder] of [
    [1310,['advance','phalanx','phalanx'],0],
    [1309,['advance','phalanx'],29],
    [1250,['advance'],0]
  ]){
    const {game,p,own}=match(gold,0,1260)
    assert.equal(p.metallurgy,1)
    assert.deepEqual(buy(game),orders)
    assert.equal(own('town')[0].queue[0].metalShift,625)
    const jobs=own('barracks').flatMap(b=>b.queue)
    assert.deepEqual(jobs.map(j=>j.metalShift),orders.slice(1).map(()=>30))
    assert.deepEqual([p.gold,p.iron,p.food],[remainder,0,60-30*jobs.length])
  }
})

test('AoC metallurgy AI also covers missing gold with iron and respects an unfunded food reserve',()=>{
  const {game,p,own}=match(0,1250,1199)
  assert.deepEqual(buy(game),[])
  assert.deepEqual([p.gold,p.iron,p.food],[0,1250,1199])
  p.food++
  while(game.tick%10)step(game)
  assert.deepEqual(buy(game),['advance'])
  assert.equal(own('town')[0].queue[0].metalShift,-625)
  assert.deepEqual([p.gold,p.iron,p.food],[0,0,0])
})

test('AoC metallurgy AI skips surplus mining and old matches keep their separate metal budgets',()=>{
  const {game,p}=match(0,3000,1199)
  const mining=()=>decide(game).filter(o=>o.type==='gather')
    .map(o=>game.entities.find(e=>e.id===o.target).type).filter(k=>k==='gold'||k==='iron')
  assert.deepEqual(mining(),[])
  delete p.metallurgy
  assert.ok(mining().includes('gold'))
  assert.deepEqual(buy(game),['phalanx','phalanx'])
  assert.deepEqual([p.gold,p.iron,p.food],[0,2940,1139])
})

test('AoC metallurgy AI spends the native metal first and recalculates each barracks payment',()=>{
  const {game,p,own}=match(35,25,60)
  assert.deepEqual(buy(game),['phalanx','phalanx'])
  assert.deepEqual(own('barracks').map(b=>b.queue[0].metalShift),[5,30])
  assert.deepEqual([p.gold,p.iron,p.food],[0,0,0])
})
