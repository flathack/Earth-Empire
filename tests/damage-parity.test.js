import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {roster} from '../web/infantry.js'
import {roster as archers} from '../web/archery.js'
import {catalogue} from '../web/army.js'
import {equip} from '../src/army.js'
import {damage} from '../src/damage.js'
import {command,createGame,step} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'

// Captured from 79149e2 before moving direct hits into the Rust kernel.
const expected={EE:'d35296caa70198f0c53ffdec2d60f69d855fc797d52ace2c909425676b7c1110',AoC:'27d31a17b23ddf207e6682412da187129bedb677765f87a0b4c1856509ec9ca6'}
for(const profile of ['EE','AoC']){
  test(profile+' combat pairs retain the pre-port damage sequence',()=>{
    const attackers=[32,136,...roster(profile).map(u=>u.object),...archers(profile).map(u=>u.object)]
    const targets=[...attackers,34,35,37,41,42,43,52,54,60,5]
    const hash=createHash('sha256')
    for(const a of attackers)for(const b of targets){
      const samples=[{}, {morale:3}, {morale:5,moraleLimit:2}, {armor:500},
        {computerDifficulty:'easy'}, {computerDifficulty:'hard'},
        {objectClass:5,heightDifference:0.82}, {objectClass:5,heightDifference:-0.41}]
      hash.update(JSON.stringify(samples.map(opts=>damage(profile,a,b,opts))))
    }
    const result=hash.digest('hex')
    assert.equal(result,expected[profile])
  })

  test(profile+' spearman strikes a clubman in the simulation and replay',()=>{
    const game=createGame(2,{profile,startEpoch:2})
    const fighters=game.entities.filter(e=>e.type==='soldier')
    const [a,b]=[fighters[0],fighters[2]]
    const {byId}=catalogue(profile)
    equip(a,byId.get('spearman'))
    equip(b,byId.get('clubman'))
    Object.assign(a,{x:0,z:0})
    Object.assign(b,{x:0.5,z:0})
    const log=recordFrom(game,updateVision(game))
    const attack={type:'attack',ids:[a.id],target:b.id,aocStatus:true,attack:999}
    assert.equal(command(game,0,attack),null)
    recordOrder({game,replay:log},0,1,attack)
    const hp=b.hp
    step(game)
    assert.equal(hp-b.hp,22)
    assert.equal(checksum(replay(log,1)),checksum(game))
  })
}
