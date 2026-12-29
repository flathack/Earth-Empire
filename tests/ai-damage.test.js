import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame,withRoles} from '../src/sim.js'
import {damage} from '../src/damage.js'
import {updateVision} from '../src/visibility.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'

function firstHit(profile,difficulty,seat){
  const game=withRoles({...createGame(2,{profile,difficulty}),teams:[0,1]},['human','computer'])
  const attacker=game.entities.find(e=>e.type==='soldier'&&e.owner===seat)
  const target=game.entities.find(e=>e.type==='villager'&&e.owner!==seat)
  Object.assign(attacker,{x:target.x+.5,z:target.z})
  const data={game,replay:recordFrom(game,updateVision(game))}
  const before=target.hp
  const order={type:'attack',ids:[attacker.id],target:target.id,difficulty:'hard',computerDifficulty:'hard'}
  assert.equal(command(game,seat,order),null)
  recordOrder(data,seat,seat?null:1,order)
  step(game)
  assert.equal(checksum(replay(data.replay,1)),checksum(game))
  return before-target.hp
}

test('only expansion computer attacks use difficulty damage, including replay',()=>{
  for(const profile of ['EE','AoC']){
    const hits=seat=>[undefined,'easy','medium','hard'].map(level=>firstHit(profile,level,seat))
    assert.deepEqual(hits(0),[15,15,15,15])
    assert.deepEqual(hits(1),profile==='EE'?[15,15,15,15]:[15,10,15,22])
  }
})

test('AI multiplier preserves target exclusions, armour, minimum and morale',()=>{
  for(const computerDifficulty of ['easy','medium','hard']){
    const options={computerDifficulty,attack:20,armor:2}
    const expected={easy:18,medium:28,hard:42}[computerDifficulty]
    assert.equal(damage('AoC',20,21,options),expected)
    assert.equal(damage('AoC',20,21,{...options,morale:5}),expected/2)
    assert.equal(damage('AoC',20,21,{...options,armor:500}),1)
    assert.equal(damage('AoC',20,5,options),0)
  }
})
