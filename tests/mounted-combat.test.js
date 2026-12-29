import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,step} from '../src/sim.js'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'
import {recordFrom,replay,checksum} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'

for(const profile of ['EE','AoC']){
  for(const [unit,startEpoch,range,damage] of [
    ['elephant-archer',4,4,25],['chariot-archer',4,4,17],['cavalry-archer',6,5,23]
  ])test(profile+' '+unit+' approaches the footprint, reloads and replays',()=>{
    for(const offset of [0,.00001]){
      const game=createGame(2,{profile,startEpoch,stock:'deathmatch'})
      const shooter=game.entities.find(e=>e.type==='soldier'&&e.owner===0)
      const [target,nearby]=game.entities.filter(e=>e.type==='villager'&&e.owner===1)
      equip(shooter,catalogue(profile).byId.get(unit))
      Object.assign(shooter,{x:0,z:-1})
      Object.assign(target,{x:0,z:range+.35-1+offset})
      Object.assign(nearby,{x:1,z:target.z})
      const hp=target.hp
      assert.equal(command(game,0,{type:'attack',ids:[shooter.id],target:target.id}),null)
      const log=recordFrom(game,updateVision(game))
      const first=offset?2:1
      while(game.tick<first+4){
        step(game)
        const elapsed=game.tick-first
        assert.equal(target.hp,hp-(elapsed<0?0:elapsed<4?1:2)*damage)
        assert.equal(nearby.hp,hp)
        if(elapsed===0||elapsed===4)assert.deepEqual(shooter.shot,{tick:game.tick,target:target.id})
        assert.ok(Math.abs(target.z-shooter.z-range-.35)<1e-8)
      }
      assert.equal(checksum(game),checksum(replay(log,game.tick)))
    }
  })
}
