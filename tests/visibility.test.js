import test from 'node:test'
import assert from 'node:assert/strict'
import { updateVision, playerView, canTarget } from '../src/visibility.js'

const entity = (id, type, owner, x, z = 0) => ({ id, type, owner, x, z, hp: 100, maxHp: 100 })
const scenario = (...entities) => ({ players: [{ gold: 50 }, { gold: 200 }], entities, nextId: 99 })
const at = (vision, x, z) => vision[(z + 50) * 100 + x + 50]

test('grid is row-major, clipped at both boundaries, with separate town and unit ranges', () => {
  const game = scenario(entity(1, 'town', 0, -50, 0), entity(2, 'soldier', 1, 50, 50))
  const [a, b] = updateVision(game)
  assert.equal(a.vision.length, 10000)
  assert.equal(at(a.vision, -33, 0), '2')
  assert.equal(at(a.vision, -33, 1), '0')
  assert.equal(at(a.vision, 49, -1), '0')
  assert.equal(at(b.vision, 49, 37), '2')
  assert.equal(at(b.vision, 49, 36), '0')
  assert.equal(at(b.vision, -50, 49), '0')
  const [revealed] = updateVision(game, [], true)
  assert.equal(at(revealed.vision, 49, 49), '1')
  assert.deepEqual(playerView(game, 0, revealed).entities, [game.entities[0]])
})

test('leaving sight hides moving units, cancels pursuit and freezes last known buildings and resources', () => {
  const scout = entity(1, 'soldier', 0, 0)
  const enemy = entity(2, 'soldier', 1, 10)
  const town = entity(3, 'town', 1, 9)
  const mine = entity(4, 'gold', -1, 7)
  const game = scenario(scout, enemy, town, mine)
  scout.order = { type:'attack', target:2 }
  enemy.order = { type:'move', x:30, z:40 }
  town.queue = [{ kind:'villager' }]
  let fog = updateVision(game)
  const first = playerView(game, 0, fog[0])
  assert.equal(first.entities.length, 4)
  assert.deepEqual(first.players, [{ gold:50 }, null])
  assert.ok(!('nextId' in first))
  assert.ok(!('order' in first.entities[1]))
  assert.ok(!('queue' in first.entities[2]))
  assert.ok(canTarget(game, fog[0], scout.order))
  scout.x = -30
  town.hp = 20
  mine.hp = 1
  fog = updateVision(game, fog)
  assert.equal(scout.order, null)
  assert.equal(at(fog[0].vision, 10, 0), '1')
  assert.ok(!canTarget(game, fog[0], { type:'attack', target:2 }))
  assert.ok(!canTarget(game, fog[0], { type:'gather', target:4 }))
  game.entities = [scout, mine]
  fog = updateVision(game, JSON.parse(JSON.stringify(fog)))
  const outOfSight = playerView(game, 0, fog[0])
  assert.deepEqual(outOfSight.entities.map(e => [e.id, e.hp, !!e.remembered]),
    [[1,100,false],[3,100,true],[4,100,true]])
  scout.x = 0
  fog = updateVision(game, fog)
  const back = playerView(game, 0, fog[0])
  assert.deepEqual(back.entities.map(e => [e.id, e.hp, !!e.remembered]), [[1,100,false],[4,1,false]])
  scout.hp = 0
  assert.ok(!updateVision(game, fog)[0].vision.includes('2'))
})

test('revealing terrain never exposes unseen settlements, resources or soldiers',()=>{
  const scout=entity(1,'villager',0,-32)
  const soldier=entity(2,'soldier',1,32)
  const town=entity(3,'town',1,36)
  const mine=entity(4,'gold',-1,36)
  const game=scenario(scout,soldier,town,mine)
  game.settings={revealMap:true}
  let fog=updateVision(game)
  const view=()=>playerView(game,0,fog[0])
  assert.deepEqual(view().entities,[scout])
  assert.equal(at(view().vision,36,0),'1')
  assert.equal(canTarget(game,fog[0],{type:'attack',target:2}),false)
  assert.equal(canTarget(game,fog[0],{type:'gather',target:4}),false)
  scout.x=30
  fog=updateVision(game,fog)
  assert.equal(view().entities.length,4)
  scout.x=-32
  fog=updateVision(game,fog)
  town.hp=50
  mine.hp=0
  fog=updateVision(game,fog)
  assert.deepEqual(view().entities.map(e=>[e.id,e.hp,!!e.remembered]),
    [[1,100,false],[3,100,true],[4,100,true]])
})

test('only current shots with two visible endpoints survive a player snapshot',()=>{
  const archer=entity(1,'archer',0,0)
  const enemy=entity(2,'soldier',1,10)
  const game=scenario(archer,enemy)
  game.tick=7
  game.settings={revealMap:true}
  archer.shot={tick:7,target:2}
  const view=()=>playerView(game,0,updateVision(game)[0]).entities[0]
  assert.deepEqual(view().shot,archer.shot)
  enemy.x=20
  assert.ok(!('shot' in view()))
  enemy.x=10
  game.tick++
  assert.ok(!('shot' in view()))
  assert.deepEqual(archer.shot,{tick:7,target:2})
})
