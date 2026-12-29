import test from 'node:test'
import assert from 'node:assert/strict'
import { damage, structureID } from '../src/damage.js'
import { roster } from '../web/infantry.js'
import { roster as archers } from '../web/archery.js'

test('weapon counters, family bonuses and armour follow the isolated runtime examples', () => {
  for (const profile of ['EE', 'AoC']) {
    assert.equal(damage(profile,10,20), 8)
    assert.equal(damage(profile,10,24), 14)
    assert.equal(damage(profile,24,10), 12)
    assert.equal(damage(profile,24,136), 32)
    assert.equal(damage(profile,136,20), 26)
    assert.equal(damage(profile,20,21,{ attack:20, armor:2 }), 28)
  }
  assert.equal(damage('EE',20,21,{ attack:20, armor:2, aocStatus:true }), 28)
  assert.equal(damage('AoC',20,21,{ attack:20, armor:2, aocStatus:true }), 43)
  assert.equal(damage('AoC',151,788), 62)
})

test('ineligible targets never receive minimum damage', () => {
  assert.equal(damage('EE',19,24), 0)
  assert.equal(damage('EE',19,5), 55)
  assert.equal(damage('EE',262,24), 0)
  assert.equal(damage('EE',262,35), 60)
  assert.equal(damage('EE',20,5), 0)
  assert.equal(damage('EE',20,21,{ attack:0 }), 0)
  assert.equal(damage('EE',20,21,{ attack:-1 }), 0)
  assert.equal(damage('EE',20,21,{ armor:18 }), 1)
  assert.equal(damage('EE',20,21,{ armor:18, morale:10 }), 0)
})

test('nearest ties to even, explicit rounding alternatives and height probes', () => {
  const values = ['nearest','down','up','truncate'].map(rounding => damage('EE',24,20,{ rounding }))
  assert.deepEqual(values, [22,22,23,22])
  const heights = [-2,-0.41,-0.4,0,0.81,0.82,2]
  const probe = objectClass => heights.map(heightDifference => damage('EE',20,21,{
    attack:20, armor:2, objectClass, heightDifference,
  }))
  assert.deepEqual(probe(5), [22,22,28,28,28,42,42])
  assert.deepEqual(probe(1), Array(7).fill(28))
})

test('morale subtracts a rounded reduction subject to cap', () => {
  assert.equal(damage('EE',32,24,{ attack:20, morale:5 }), 10)
  assert.equal(damage('EE',32,24,{ attack:20, morale:5, moraleLimit:3 }), 14)
  assert.equal(damage('EE',32,24,{ attack:15, morale:3 }), 11)
  assert.equal(damage('EE',32,24,{ attack:45, morale:5 }), 23)
  assert.equal(damage('EE',32,24,{ morale:12 }), 0)
  assert.equal(damage('EE',32,24,{ morale:-1 }), 5)
})

test('citizen, buildings and every barracks type have a defined interaction', () => {
  for (const profile of ['EE','AoC']) {
    const buildings = ['settlement','town','capital','house','barracks','farm','granary','archery'].map(type => structureID(profile,type))
    const citizen = structureID(profile,'villager')
    assert.deepEqual(buildings,[43,35,41,37,34,42,52,54])
    assert.equal(citizen,32)
    assert.equal(damage(profile,citizen,citizen),15)
    for (const id of buildings) {
      assert.equal(damage(profile,citizen,id),1)
      assert.equal(damage(profile,id,citizen),0)
    }
    for (const {object} of roster(profile)) {
      assert.ok(damage(profile,citizen,object) > 0)
      assert.equal(damage(profile,object,citizen) > 0, ![19,262].includes(object))
      assert.equal(damage(profile,object,35) > 0, object !== 19)
    }
  }
})

test('missing IDs, profile mismatch and invalid stats fail closed', () => {
  assert.equal(structureID('EE','unknown'), null)
  assert.equal(structureID('other','town'), null)
  assert.equal(damage('EE',788,20), 0)
  assert.equal(damage('EE',20,788), 0)
  assert.equal(damage('EE',20,null), 0)
  assert.equal(damage('EE',-1,24), 0)
  assert.equal(damage('other',20,24), 0)
  assert.equal(damage('EE',20,24,{ attack:NaN }), 0)
})

test('range units use the appropriate counters, target families and armour', () => {
  for (const profile of ['EE','AoC']) {
    assert.equal(damage(profile,16,24), 720)
    assert.equal(damage(profile,12,24), 36)
    assert.equal(damage(profile,11,677), 3)
    assert.equal(damage(profile,24,277), 25)
    assert.equal(damage(profile,20,11), 6)
    assert.equal(damage(profile,15,296), 20)
    assert.equal(damage(profile,296,20), 16)
    for (const {object} of archers(profile)) {
      assert.ok(damage(profile,object,54) > 0)
      assert.ok(damage(profile,object,32) > 0)
      assert.ok(damage(profile,32,object) > 0)
      assert.equal(damage(profile,object,5), 0)
      assert.equal(damage(profile,19,object), 0)
      assert.equal(damage(profile,262,object), 0)
    }
  }
})

test('settlement development changes durability but retains the building damage family', () => {
  for (const profile of ['EE','AoC']) {
    const stages = ['settlement','town','capital'].map(type => structureID(profile,type))
    for (const {object} of [...roster(profile), ...archers(profile)]) {
      const expected = damage(profile,object,35)
      for (const stage of stages) assert.equal(damage(profile,object,stage), expected)
    }
    for (const stage of stages) {
      assert.equal(damage(profile,262,stage), 60)
      assert.equal(damage(profile,19,stage), 0)
    }
  }
})

test('houses are ordinary building targets in both profiles', () => {
  for (const profile of ['EE','AoC']) {
    const house = structureID(profile,'house')
    assert.equal(house,37)
    for (const {object} of [...roster(profile), ...archers(profile)]) {
      assert.equal(damage(profile,object,house), damage(profile,object,35))
    }
    assert.equal(damage(profile,262,house),60)
    assert.equal(damage(profile,149,house),38)
    assert.equal(damage(profile,19,house),0)
  }
})
