import test from 'node:test'
import assert from 'node:assert/strict'
import {explore} from '../src/scouting.js'
import {createGame} from '../src/sim.js'
import {landSegment} from '../web/terrain-rules.js'

const unknown='0'.repeat(10000),memory='1'.repeat(10000)

test('scouting replaces the entire seat mask and rejects a partial copy',()=>{
  const base={x:10.5,z:-12.5},units=[{x:0,z:0,id:17}]
  const goal=(vision,mapType='river')=>explore({settings:{mapType},vision,tick:0},base,units,false)
  const center=memory.slice(0,5050)+'0'+memory.slice(5051)
  assert.deepEqual(goal(unknown),{x:-10,z:13})
  assert.deepEqual(goal(center,'plains'),{x:0,z:0})
  assert.throws(()=>goal(center.slice(1)),/Invalid exploration mask/)
  assert.throws(()=>goal('x'+center.slice(1)),/Invalid exploration mask/)
  assert.deepEqual(goal(center),{x:-10,z:13})
})

test('interleaved rooms use their own terrain and only a patrol revisits explored ground',()=>{
  const rooms=[5,3,4].map(terrainKind=>{
    const game=createGame(2,{mapType:'generated',terrainKind,mapSize:0,seed:42})
    const base=game.entities.find(e=>e.owner===0&&e.type==='town')
    const units=[game.entities.find(e=>e.owner===0&&e.type==='soldier')]
    const goal=(vision,patrol=false)=>explore({settings:game.settings,tick:200,vision},base,units,patrol)
    const first=goal(unknown)
    assert.ok(first&&landSegment(game.settings,units[0],first))
    assert.equal(goal(memory),null)
    const patrol=goal(memory,true)
    assert.ok(patrol&&landSegment(game.settings,units[0],patrol))
    return {goal,first,patrol}
  })
  for(const {goal,first,patrol} of rooms){
    assert.deepEqual(goal(unknown),first)
    assert.deepEqual(goal(memory,true),patrol)
    assert.equal(goal(memory),null)
  }
})
