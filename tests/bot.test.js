import test from 'node:test'
import assert from 'node:assert/strict'
import { botCommands } from '../src/bot.js'
import { createGame, step, command } from '../src/sim.js'
import { updateVision, playerView, canTarget } from '../src/visibility.js'

function match(bots) {
  const game=createGame()
  let fog=updateVision(game)
  const actions=new Set(), crossed=new Set()
  while(game.winner===null && game.tick<2500) {
    if(game.tick%10===0) for(const player of bots) {
      const view=playerView(game,player,fog[player])
      for(const cmd of botCommands(view,player)) {
        actions.add(cmd.type)
        assert.ok(canTarget(game,fog[player],cmd))
        assert.equal(command(game,player,cmd),null)
      }
    }
    step(game)
    fog=updateVision(game,fog)
    for(const e of game.entities) {
      if(e.type==='soldier' && (e.owner===0 ? e.z<-4 : e.z>4)) crossed.add(e.owner)
    }
  }
  return {game,actions,crossed}
}

test('bot cannot see hidden changes and never writes through its player view',()=>{
  const game=createGame()
  const view=playerView(game,1,updateVision(game)[1])
  const original=structuredClone(view)
  const commands=botCommands(view,1)
  assert.deepEqual(view,original)
  for(const enemy of game.entities.filter(e=>e.owner===0)) {
    enemy.x=-30
    enemy.z=40
  }
  game.players[0].food=0
  game.tick=600
  const later=playerView(game,1,updateVision(game)[1])
  assert.deepEqual(botCommands(later,1),botCommands({...original,tick:600},1))
  assert.ok(commands.some(c=>c.type==='gather'))
  assert.ok(commands.some(c=>c.type==='build'))
  assert.equal(commands.some(c=>c.type==='attack'),false)
})

test('remembered buildings guide exploration and only visible targets trigger attacks',()=>{
  const game=createGame()
  game.tick=700
  const view=playerView(game,0,updateVision(game)[0])
  const barracks={type:'barracks',id:900,owner:1,x:25,z:-30,remembered:true}
  view.entities.push(barracks)
  const commands=botCommands(view,0)
  assert.equal(commands.some(c=>c.type==='attack'),false)
  assert.ok(commands.some(c=>c.type==='move' && c.x===25 && c.z===-30))
  view.entities.push({type:'soldier',id:901,owner:1,x:-9,z:7})
  assert.equal(botCommands(view,0).find(c=>c.type==='attack').target,901)
  assert.deepEqual(botCommands({...view,winner:0},0),[])
})

test('AI builds, researches, advances and wins from each bank against an idle opponent',()=>{
  for (const player of [0,1]) {
    const {game,actions,crossed}=match([player])
    assert.equal(game.winner,player)
    assert.equal(game.players[player].researched,true)
    assert.equal(game.players[player].epoch,4)
    assert.ok(crossed.has(player))
    for (const action of ['gather','train','build','research','advance','move','attack'])
      assert.ok(actions.has(action))
  }
})

test('AI mirror match is deterministic and the winner breaks through the crossing',()=>{
  const a=match([0,1]), b=match([0,1])
  assert.notEqual(a.game.winner,null)
  assert.ok(a.crossed.has(a.game.winner))
  assert.deepEqual(a.game,b.game)
})
