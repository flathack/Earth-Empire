import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,step} from '../src/sim.js'
import {botCommands} from '../src/bot.js'
import {updateVision,playerView} from '../src/visibility.js'
import {checkpoint,checksum,recordFrom,recordOrder,replay} from '../src/replay.js'

test('recorded orders reproduce a complete match without running the bot again',()=>{
  const game=createGame(),data={game,fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  while(game.winner===null&&game.tick<4500){
    if(game.tick%10===0)for(let i=0;i<2;i++){
      for(const cmd of botCommands(playerView(game,i,data.fog[i]),i)){
        assert.equal(command(game,i,cmd),null)
        recordOrder(data,i,game.tick,cmd)
      }
    }
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
  }
  assert.notEqual(game.winner,null)
  const log=JSON.parse(JSON.stringify(data.replay))
  assert.equal(checksum(replay(log,game.tick)),checksum(game))
  assert.equal(replay(log,535).tick,535)
  log.checks[3].hash='wrong'
  assert.throws(()=>replay(log,game.tick),/mismatch at tick 400/)
  assert.throws(()=>replay({...log,rules:'unknown'},500),/Unsupported/)
})
