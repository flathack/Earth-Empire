import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {configure} from '../src/lobby.js'
import {runComputers} from '../src/computers.js'
import {updateVision} from '../src/visibility.js'
import {checkpoint,checksum,replay} from '../src/replay.js'
import {checkSave} from '../src/saves.js'

for(const profile of ['EE','AoC'])for(const options of [{},{revealMap:true},{mapType:'plains',seed:42}])test(profile+' computer duel runs from lobby to conquest with two observers '+JSON.stringify(options),()=>{
  const game=createGame(5,{profile,...options})
  const room={
    data:{game,version:1,seats:['host',null,null,null,'guest'],lobby:[0,1,1,0,2],
      roles:['observer','computer','closed','computer','observer']},
    clients:new Map([0,4].map(i=>[i,{readyState:1}])),ready:[true,false,false,false,true]
  }
  assert.equal(configure(room,0,{type:'start'},()=>true),undefined)
  let data=room.data
  checkSave(data)
  while(data.game.tick<9000&&data.game.winner===null){
    runComputers(data,command)
    step(data.game)
    data.fog=updateVision(data.game,data.fog)
    checkpoint(data)
    if(data.game.tick===500){
      data=JSON.parse(JSON.stringify(data))
      checkSave(data)
      assert.equal(checksum(replay(data.replay,500)),checksum(data.game))
    }
  }
  const {winner,tick,players}=data.game
  assert.ok([1,3].includes(winner),'expected conquest within 15 simulated minutes')
  assert.ok(data.replay.orders.every(o=>o.seq===null&&[1,3].includes(o.player)))
  for(const seat of [1,3]){
    assert.ok(players[seat].epoch>=4)
    assert.ok(data.replay.orders.some(o=>o.player===seat&&o.cmd.type==='attack'))
  }
  const restored=JSON.parse(JSON.stringify(data))
  checkSave(restored)
  assert.equal(checksum(replay(restored.replay,tick)),checksum(data.game))
})
