import test from 'node:test'
import assert from 'node:assert/strict'
import { command, createGame, step } from '../src/sim.js'

function attack(game, unit, target) {
  assert.equal(command(game,unit.owner,{type:'attack',ids:[unit.id],target:target.id}),null)
}

function until(game, predicate, limit) {
  for (let i=0; i<limit && !predicate(); i++) step(game)
  assert.ok(predicate(), 'condition did not occur within ' + limit + ' ticks')
}

// Keep a single defending town and two attacking spearmen. Build the house
// through the simulation so the tests also exercise construction eligibility.
function battle(profile, targetType='villager') {
  const game = createGame(2,{profile,startEpoch:3})
  const [siege,attacker] = game.entities.filter(e=>e.owner===0 && e.type==='soldier')
  const town = game.entities.find(e=>e.owner===1 && e.type==='town')
  const builder = game.entities.find(e=>e.owner===1 && e.type==='villager')
  const defender = game.entities.find(e=>e.owner===1 && e.type===targetType && e!==builder)
  assert.equal(attacker.unit,'spearman')
  game.entities=[siege,attacker,town,builder,defender]
  Object.assign(builder,{x:town.x,z:town.z-3.8})
  Object.assign(defender,{x:town.x+10,z:town.z-10})
  Object.assign(attacker,{x:defender.x+0.9,z:defender.z})
  Object.assign(siege,{x:town.x,z:town.z-8.2})
  assert.equal(command(game,1,{type:'build',kind:'house',ids:[builder.id],x:town.x,z:town.z-6}),null)
  const house=game.entities.at(-1)
  assert.equal(house.type,'house')
  until(game,()=>house.buildLeft===0,100)
  assert.equal(house.hp,500)
  return {game,town,attacker,siege,defender,house}
}

for (const profile of ['EE','AoC']) {
  test(profile+' protects a defender at the square corner, not beyond either axis',()=>{
    for (const [dx,dz,loss] of [[10,-10,13],[-10,10,13],[10.01,-10,15],[10,-10.01,15]]) {
      const {game,town,attacker,defender}=battle(profile,'soldier')
      Object.assign(defender,{x:town.x+dx,z:town.z+dz})
      Object.assign(attacker,{x:defender.x+0.9,z:defender.z})
      const before=defender.hp
      attack(game,attacker,defender)
      step(game)
      assert.equal(before-defender.hp,loss,'offset '+dx+','+dz)
    }
  })

  test(profile+' a fleeing citizen loses protection on leaving the town zone',()=>{
    const {game,town,attacker,defender,house}=battle(profile)
    attack(game,attacker,defender)
    const before=defender.hp
    step(game)
    assert.equal(before-defender.hp,13)
    assert.equal(command(game,1,{type:'move',ids:[defender.id],x:town.x+18,z:defender.z}),null)
    until(game,()=>defender.hp<before-13,15)
    assert.ok(defender.x>town.x+10)
    assert.equal(house.hp,500)
    assert.equal(before-defender.hp,13+15)
  })

  test(profile+' a destroyed house stops protecting citizens after the destruction tick',()=>{
    const {game,attacker,siege,defender,house}=battle(profile)
    attack(game,siege,house)
    // The building itself is unprotected. Each strike deals five damage.
    step(game)
    assert.equal(house.hp,495)
    until(game,()=>house.hp===5 && siege.cooldown===1,500)
    attack(game,attacker,defender)
    const before=defender.hp
    step(game)
    assert.ok(!game.entities.includes(house))
    // Attacks share the house count captured at tick start, even when the
    // building is destroyed earlier in iteration order than the citizen hit.
    assert.equal(before-defender.hp,13)
    until(game,()=>defender.hp<before-13,10)
    assert.equal(before-defender.hp,13+15)
  })
}
