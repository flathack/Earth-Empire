import test from 'node:test'
import assert from 'node:assert/strict'
import {complete,exitPoint,finish,relocate} from '../src/production.js'

test('all exit directions retain exact replay coordinates and wait at a full ring',()=>{
  const site={owner:0,type:'town',x:-13.25,z:18.75,queue:[]}
  const game={settings:{mapType:'plains'},entities:[site]}
  const next={kind:'advance',left:20}
  site.queue.push({kind:'villager',left:2},next)
  assert.equal(complete(game,site,site.queue[0]),0)
  for(let i=0;i<24;i++){
    const angle=Math.ceil(i/2)*(i%2?1:-1)*Math.PI/12
    const point={x:site.x+3.6*Math.cos(angle),z:site.z+3.6*Math.sin(angle)}
    assert.equal(complete(game,site,site.queue[0]),finish.land)
    assert.deepEqual(exitPoint(),point)
    assert.deepEqual(site.queue,[next])
    game.entities.push({...point,owner:0,hp:1,type:'villager'})
    site.queue.unshift({kind:'soldier',left:1})
  }
  assert.equal(complete(game,site,site.queue[0]),0)
  assert.deepEqual(site.queue,[{kind:'soldier',left:1},{kind:'advance',left:20}])
  game.entities.pop()
  assert.equal(complete(game,site,site.queue[0]),finish.land)
  assert.equal(site.queue[0].left,20)
})

test('relocation respects earlier moves, ignores foreign blueprints and retains fractional bearings',()=>{
  const site={owner:0,type:'barracks',x:10.125,z:12.875}
  const worker={owner:0,type:'villager',x:10.25,z:13,hp:1}
  const other={...worker}
  const first={x:site.x+2.6*Math.cos(Math.PI/4),z:site.z+2.6*Math.sin(Math.PI/4)}
  const plan={...first,hp:1,owner:1,planned:true,type:'house'}
  const game={settings:{},entities:[worker,other,plan]}
  assert.deepEqual(relocate(game,site,new Map(),worker),first)
  assert.notDeepEqual(relocate(game,site,new Map([[other,first]]),worker),first)
  plan.owner=0
  assert.notDeepEqual(relocate(game,site,new Map(),worker),first)
})
