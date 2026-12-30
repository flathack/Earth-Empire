import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {checkScenario} from '../web/scenarios.js'
import {population} from '../web/population.js'
import {createGame,command,step} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {updateVision,playerView} from '../src/visibility.js'
import {checksum,replay,recordFrom,recordOrder} from '../src/replay.js'

const [script]=JSON.parse(readFileSync(new URL('../docs/szenarien/aufgebot.json',import.meta.url))).chapters
function setup(){
  const game=createGame(2,{},script),fog=updateVision(game)
  game.roles=['human','computer']
  const data={game,version:1,solo:true,seats:['local','computer'],fog,replay:recordFrom(game,fog)}
  const hero=game.entities.at(-1),worker=game.entities.find(e=>e.id===3)
  const cmd={type:'conscript',ids:[hero.id],target:worker.id}
  return {game,data,hero,worker,cmd}
}
test('consul is exclusive to solo AoC v4 epoch V and cannot be duplicated',()=>{
  checkScenario(script)
  for(const diff of [{version:3},{age:4},{profile:'EE'},{objects:[]},
    {objects:[...script.objects,{...script.objects[0],x:2}]},{objects:[{...script.objects[0],side:1}]}]){
    assert.throws(()=>checkScenario({...script,...diff}))
  }
  for(const profile of ['EE','AoC']){
    const game=createGame(2,{profile,startEpoch:5,stock:'deathmatch'})
    game.entities.find(e=>e.id===7).unit='caesar'
    assert.equal(command(game,0,{type:'conscript',ids:[7],target:3}),'conscriptTarget')
  }
})
test('two recruits win the mission with unchanged population and replay after a mid-cast save',()=>{
  const {game,hero,data,cmd,worker}=setup()
  assert.equal(playerView(game,0,data.fog[0]).mission.consul,hero.id)
  const initial=population(game,0)
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  step(game)
  assert.equal(hero.order.left,1)
  checkSave(data)
  const restored=structuredClone(game)
  for(const change of [g=>g.mission.consul++,g=>g.entities.at(-1).order.left=3,
    g=>g.entities.at(-1).unit='hannibal',g=>g.entities.at(-1).owner=1]){
    const copy=structuredClone(data)
    change(copy.game)
    assert.throws(()=>checkSave(copy),IncompatibleSave)
  }
  step(game);step(restored)
  assert.equal(checksum(game),checksum(restored))
  assert.equal(worker.type,'soldier')
  assert.equal(worker.unit,'pilum')
  assert.equal(worker.hp,155)
  assert.equal(game.players[0].gold,25)
  assert.equal(command(game,0,cmd),'conscriptTarget')
  const second={...cmd,target:4}
  assert.equal(command(game,0,second),null)
  recordOrder(data,0,2,second)
  step(game);step(game)
  assert.equal(game.players[0].gold,0)
  assert.equal(game.winner,0)
  assert.deepEqual(population(game,0),initial)
  checkSave(data)
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
})
test('stop, lost ownership, cargo, range, death and depleted gold cancel without spending',()=>{
  for(const change of [
    ({game,cmd})=>command(game,0,{type:'stop',ids:cmd.ids}),
    ({worker})=>worker.owner=1,({worker})=>worker.load=1,({worker})=>worker.x=-20,
    ({worker})=>worker.hp=0,({hero})=>hero.hp=0,({game})=>game.players[0].gold=24]){
    const state=setup(),{game,worker,cmd}=state
    assert.equal(command(game,0,cmd),null)
    step(game)
    change(state)
    const gold=game.players[0].gold
    step(game)
    assert.equal(game.players[0].gold,gold)
    assert.equal(worker.type,'villager')
  }
})
test('wounds persist and the old job ends on recruitment',()=>{
  const {game,worker,cmd}=setup()
  const previous=worker.maxHp
  worker.hp=32
  assert.equal(command(game,0,{type:'move',ids:[worker.id],x:-10,z:12}),null)
  assert.equal(command(game,0,cmd),null)
  step(game);step(game)
  assert.equal(worker.hp,Math.round(155*32/previous))
  assert.equal(worker.order,null)
})
