import {plainsYaw} from '../web/camera.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {recordFrom} from '../src/replay.js'
import {settingsFor} from '../web/epochs.js'
import {footprint} from '../web/construction.js'
import {plainsLayout} from '../src/plains.js'

const plains=seed=>({mapType:'plains',seed})
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('plains require an unsigned 32-bit seed and leave river saves unchanged',()=>{
  for(const seed of [undefined,null,'42',1.5,-1,2**32,NaN])assert.throws(()=>settingsFor(plains(seed)),RangeError)
  assert.throws(()=>settingsFor({seed:0}),RangeError)
  assert.deepEqual(createGame(2,{mapType:'river'}),createGame(2))
  assert.notDeepEqual(plainsLayout(2,0).starts,plainsLayout(2,1).starts)
})

test('seeded towns have matching supplies, clear footprints and space inside the board',()=>{
  for(let n=2;n<=8;n++)for(const seed of [0,1,42,1234567,0xffffffff]){
    const game=createGame(n,plains(seed))
    assert.deepEqual(game,createGame(n,plains(seed)))
    const all=game.entities
    const towns=all.filter(e=>e.type==='town')
    assert.equal(towns.length,n)
    for(const town of towns){
      const counts={}
      for(const e of all.filter(e=>distance(e,town)<15))counts[e.type]=(counts[e.type]||0)+1
      assert.deepEqual(counts,{town:1,barracks:1,villager:4,soldier:2,berries:1,stone:1,iron:1,gold:1,tree:12,deer:1})
    }
    for(const [i,e] of all.entries()){
      assert.ok(Math.max(Math.abs(e.x),Math.abs(e.z))+footprint(e)<50)
      for(let j=0;j<i;j++)assert.ok(distance(e,all[j])>footprint(e)+footprint(all[j]))
    }
  }
})

test('save and replay both validate the generator version, state and seed',()=>{
  const game=createGame(2,plains(0))
  const data={version:1,seats:['a','b'],game,replay:recordFrom(game,[])}
  checkSave(data)
  for(const initial of [false,true])for(const field of ['version','state','seed']){
    const copy=structuredClone(data)
    const snapshot=initial?copy.replay.initial.game:copy.game
    if(field==='seed')snapshot.settings.seed++
    else snapshot.mapGenerator[field]++
    assert.throws(()=>checkSave(copy),IncompatibleSave)
  }
})

test('all starting woods sit behind the town in the initial camera view',()=>{
  for(let n=2;n<=8;n++)for(const seed of [0,42,0xffffffff]){
    const {entities}=createGame(n,plains(seed))
    for(const town of entities.filter(e=>e.type==='town')){
      const yaw=plainsYaw(town)
      const previous=Math.atan2(town.x,town.z)+Math.PI-.48
      assert.ok(Math.abs(yaw-previous)<1e-12)
      const depth=e=>Math.sin(yaw)*(e.x-town.x)+Math.cos(yaw)*(e.z-town.z)
      for(const e of entities){
        if(e.type==='tree'&&distance(e,town)<15)assert.ok(depth(e)<-5)
        if(e.type==='villager'&&e.owner===town.owner)assert.ok(depth(e)>3)
      }
    }
  }
})
