import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {recordFrom,checksum,replay} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {runComputers} from '../src/computers.js'
import {botCommands} from '../src/bot.js'
import {isWarrior} from '../web/warriors.js'

for(const [profile,startEpoch,endEpoch,id] of [['EE',3,4,'hannibal'],['AoC',14,15,'sato']]){
  test(profile+' computer promotes, trains once and finishes a replayable match',()=>{
    const game=createGame(2,{profile,startEpoch,endEpoch,stock:'deathmatch'})
    const fog=updateVision(game),data={game,fog,solo:true,replay:recordFrom(game,fog)}
    let deployed=false
    while(game.tick<1600&&game.winner===null){
      runComputers(data,command)
      step(game)
      data.fog=updateVision(game,data.fog)
      deployed||=game.entities.some(e=>e.owner===1&&e.unit===id)
    }
    const orders=data.replay.orders.filter(o=>isWarrior(o.cmd.kind))
    assert.deepEqual(orders.map(o=>[o.cmd.type,o.cmd.kind]),[['upgrade',id],['train',id]])
    assert.ok(deployed)
    assert.equal(game.winner,1)
    assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  })
}

test('the computer protects epoch costs and never duplicates an embarked warrior',()=>{
  const game=createGame(2,{profile:'EE',startEpoch:4,difficulty:'easy'})
  const own=type=>game.entities.filter(e=>e.owner===0&&e.type===type)
  for(const [type,count] of [['villager',6],['soldier',5],['barracks',2]]){
    while(own(type).length<count)game.entities.push({...structuredClone(own(type)[0]),id:game.nextId++})
  }
  const p=game.players[0]
  Object.assign(p,{researched:true,food:1200+530,iron:625+450,gold:625,wood:0})
  const view=structuredClone(playerView(game,0,updateVision(game)[0]))
  const plan=()=>botCommands(view,0).find(o=>o.ids?.includes(own('town')[0].id))
  for(const key of ['food','iron']){
    view.players[0][key]--
    assert.equal(plan().type,'advance')
    view.players[0][key]++
  }
  const recruit=plan()
  assert.equal(recruit.kind,'hannibal')
  assert.equal(command(game,0,recruit),null)
  assert.equal(p.food,1200)
  assert.equal(p.iron,625)
  view.entities.push({type:'transport',id:game.nextId++,hp:100,owner:0,x:0,z:0,passengers:[{unit:'hannibal'}]})
  assert.equal(plan().type,'advance')
})
