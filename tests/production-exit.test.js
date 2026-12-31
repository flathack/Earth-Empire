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

const fleet=[
  ['boat',{},1.66],
  ['transport',{transport:true},2.85],
  ['warRaft',{warRaft:true},2.85],
  ['hunter',{hunter:true},2],
  ['hunter',{hunter:true,ocean:true},6.65]
]

for(const [kind,hull,radius] of fleet)test('launch reserve against all hull types for '+kind+' at '+radius+' m',()=>{
  const site={owner:0,type:hull.hunter?'navalYard':'dock',hp:100,queue:[],
    ...hull.ocean?{x:-496.84,z:-1.95}:{x:-52.65,z:4.78}}
  const settings={mapType:'generated',terrainVersion:4,terrainKind:1,mapSize:hull.ocean?8:2,mapPlayers:2,seed:42}
  const game={settings,players:[{}],shoreSites:2,fishing:6,transport:6,navy:3,submarines:hull.ocean?4:3,entities:[site]}
  const launch=()=>{
    site.queue=[{kind,left:1}]
    return complete(game,site,site.queue[0])
  }
  assert.equal(launch(),finish.ship)
  const {x,z}=exitPoint()
  for(const [,other,size] of fleet){
    const ship={...other,owner:0,type:'boat',hp:100,x:x+radius+size-.001,z}
    game.entities=[site,ship]
    assert.equal(launch(),0)
    assert.deepEqual(site.queue,[{kind,left:1}])
    ship.x+=.002
    assert.equal(launch(),finish.ship)
    assert.deepEqual(exitPoint(),{x,z})
    ship.x=x+1.01
    ship.owner=1
    assert.equal(launch(),hull.ocean?0:finish.ship)
    ship.hp=0
    assert.equal(launch(),finish.ship)
  }
})

for(const ocean of [false,true])test('launch ignores undetected submarines, ocean yard '+ocean,()=>{
  const site={owner:0,type:ocean?'navalYard':'dock',hp:100,queue:[],
    ...ocean?{x:-496.84,z:-1.95}:{x:-52.65,z:4.78}}
  const settings={mapType:'generated',terrainVersion:4,terrainKind:1,mapSize:ocean?8:2,mapPlayers:2,seed:42}
  const game={settings,players:[{},{}],teams:[1,2],shoreSites:7,fishing:7,transport:6,navy:3,
    submarines:ocean?4:3,entities:[site],...ocean?{contactVision:1}:{}}
  const launch=()=>{
    site.queue=[{kind:ocean?'hunter':'boat',left:1}]
    return complete(game,site,site.queue[0])
  }
  assert.equal(launch(),finish.ship)
  const {x,z}=exitPoint()
  const sub={owner:1,x,z,type:'boat',hp:100,hunter:true,hunterLevel:0}
  game.entities.push(sub)
  game.shoreSites=6
  assert.equal(launch(),0)
  game.shoreSites=7
  assert.equal(launch(),finish.ship)
  assert.deepEqual(exitPoint(),{x,z})
  const tower={owner:0,x:x+2,z,type:'tower',hp:100}
  game.entities.push(tower)
  assert.equal(launch(),0)
  tower.hp=0
  assert.equal(launch(),finish.ship)
  game.teams=[1,1]
  assert.equal(launch(),0)
  game.teams=[1,2]
  delete sub.hunter
  sub.x+=1.1
  if(ocean)assert.equal(launch(),finish.ship) // The yard sees only three metres.
  tower.hp=100
  assert.equal(launch(),0)
})
