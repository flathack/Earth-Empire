import test from 'node:test'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {landSegment,terrainPath} from '../web/terrain-rules.js'
import {advance,segmentSet,landObstacles,DIRECT,FOLLOW,WAIT,SEARCH} from '../src/segments.js'

test('only the actual target or its dock is exempt, even across room switches',()=>{
  const a={x:1.75,z:10},dock={type:'dock',x:1.75,z:3}
  const bank={x:1.75,z:4,dock}
  const port=segmentSet([dock]),empty=segmentSet([]),other=segmentSet([{...dock}])
  assert.equal(port.clear(a,dock,true),true)
  assert.equal(port.clear(a,bank,true),true)
  assert.equal(other.clear(a,bank,true),false)
  assert.equal(empty.clear(a,bank,true),true)
  assert.equal(port.clear(a,{...dock},true),false)
  assert.equal(port.clear(a,bank,true),true)
})

test('in-place changes to location and gate footprint invalidate cached edges',()=>{
  const site={type:'wall',x:2.375,z:1.25}
  const wall=segmentSet([site]),a={x:0,z:0},b={x:4,z:0}
  assert.equal(wall.matches([site]),true)
  assert.equal(wall.clear(a,b,false),true)
  site.type='gate'
  assert.equal(wall.matches([site]),false)
  const gate=segmentSet([site])
  assert.equal(gate.clear(a,b,false),false)
  site.x+=0.001
  assert.equal(gate.matches([site]),false)
})

test('A* returns a reversed path, exempts a destination dock only on approach and keeps local detours strict',()=>{
  const a={x:-6,z:0},dock={type:'dock',x:6,z:0}
  const bank={x:5,z:0,dock}
  const port=segmentSet([{type:'house',x:0,z:0},dock])
  const path=[
    {x:1.0404525613121336,z:-1.8021166990577873},
    {x:-3.822560696626708e-16,z:-2.0809051226242667},
    {x:-1.0404525613121343,z:-1.802116699057787}
  ]
  assert.deepEqual(port.route(a,bank,false),path)
  assert.equal(port.route(a,bank,false,true),null)
  assert.equal(port.route(a,{...dock},false),null)
  assert.deepEqual(port.route(a,dock,false),path)
  assert.deepEqual(segmentSet([]).route(a,bank,false),[])
})

test('near ties preserve the two routes around a house from a88f4ca',()=>{
  const graph=segmentSet([{type:'house',x:0,z:0}])
  const a={x:-6,z:0},b={x:6,z:0}
  const normal=graph.route(a,b,false)
  assert.equal(normal[1].z,-2.0809051226242667)
  assert.equal(graph.route(a,b,false,true)[1].z,2.0809051226242667)
  assert.deepEqual(graph.route(a,b,false),normal)
})

test('the same obstacles across rooms switch between bridge and open ground',()=>{
  const a={x:20,z:10},b={x:20,z:-10},empty=segmentSet([])
  for(const river of [true,false,true]){
    const path=river?[{x:4.9,z:-4},{x:4.9,z:4}]:[]
    assert.deepEqual(empty.route(a,b,river),path)
    assert.deepEqual(empty.route(a,b,river,true),path)
  }
})

// Baseline from graph(), route() and detour() in a88f4ca, before the host
// stopped calculating the ring around every obstacle. Keep input order fixed.
test('6000 fixed-map routes match the old waypoint coordinates and order',()=>{
  let state=380
  const coordinate=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32)*100-50
  const point=()=>({x:coordinate(),z:coordinate()})
  const types=['wall','gate','house','dock','town']
  const paths=[]
  for(let n=0;n<300;n++){
    const buildings=Array.from({length:1+n%20},(_,i)=>({...point(),type:types[i%types.length]}))
    const graph=segmentSet(buildings)
    for(let j=0;j<20;j++){
      const start=point(),site=buildings[j%buildings.length]
      const end=[point(),site,{...site},{...point(),dock:site},start][j%5]
      paths.push(graph.route(start,end,n%2===0,j%3===0))
    }
  }
  assert.equal(paths.filter(path=>path===null).length,1615)
  assert.equal(paths.filter(path=>path?.length).length,1214)
  assert.equal(createHash('sha256').update(JSON.stringify(paths)).digest('hex'),
    '63d73217ab491f77d5f06a2eea40d7c6962d8644dab35a9b0771a1ec57ee39fd')
})

test('a formation slot in a dock uses its own bank, identity and footprint',()=>{
  const dock={type:'dock',x:10.123,z:-3.75},slot={x:10,z:-4.1}
  const wall={type:'wall',...slot}
  const unit={x:10.123,z:-9,order:slot}
  const graph=segmentSet([dock,wall])
  const goal=graph.approach(unit,slot,.01,true)
  assert.equal(goal.target.dock,dock)
  assert.deepEqual([goal.target.x,goal.target.z,goal.reach],[10.123,-4,2.4])
  assert.equal(graph.clear(unit,goal.target,true),false)
  const open=segmentSet([dock])
  assert.equal(open.clear(unit,goal.target,true),true)
  assert.equal(open.approach(unit,slot,.01,false).target,dock)
  assert.equal(open.approach(unit,{...slot},.01,true).target.dock,undefined)
  unit.z=-6.4
  assert.equal(open.approach(unit,slot,.01,true),null)
})

test('intermediate steps pop one waypoint while final reach is checked next tick',()=>{
  const next={x:0,z:.25},order={x:0,z:1,path:[next,next]}
  const unit={x:0,z:0,order},map=segmentSet([])
  advance(unit,next,.7,.36,true)
  assert.equal(unit.z,.25)
  assert.equal(order.path.length,1)
  advance(unit,next,.7,.36,true)
  assert.equal(order.path.length,0)
  assert.equal(map.approach(unit,order,.5,false).target,order)
  advance(unit,order,.5,.36,false)
  assert.equal(unit.z,.5)
  assert.equal(map.approach(unit,order,.5,false),null)
})

test('land obstacles match legacy teams and directed diplomacy for all eight seats',()=>{
  const entities=[]
  for(const owner of [-1,0,1,2,3,4,5,6,7])
    for(const type of ['villager','soldier','priest','prophet','farm','boat','gate','wall','dock','house'])
      for(const hp of [0,20])for(const planned of [true,false])for(const buildLeft of [0,3])
        entities.push({type,owner,hp,planned,buildLeft,x:2,z:5})
  const teams=[1,0,2,2,1,1,0,1],stances=[128,128,64,16,8,2,4,1]
  for(const forts of [undefined,1,2])for(const mode of [{},{teams},{teams,diplomacy:1,stances}]){
    for(let viewer=0;viewer<8;viewer++){
      const friendly=(a,b)=>a===b||(mode.diplomacy?!!(stances[a]&(1<<b)):mode.teams&&teams[a]===teams[b])
      const expected=entities.filter(e=>e.owner>=0&&e.hp&&(!e.planned||e.owner===viewer)&&
        !['villager','soldier','priest','prophet','boat','farm'].includes(e.type)&&
        !(e.type==='gate'&&forts&&!e.buildLeft&&friendly(viewer,e.owner)&&friendly(e.owner,viewer)))
      const actual=landObstacles({...mode,forts,entities},viewer)
      assert.equal(actual.length,expected.length)
      expected.forEach((site,i)=>assert.equal(actual[i],site))
    }
  }
})

test('budget and walking decisions match both visibility checks across changing rooms',()=>{
  const dock={type:'dock',x:10,z:3},bank={x:10,z:4,dock}
  const generated={mapType:'generated',mapPlayers:2,mapSize:0,seed:42,terrainKind:1}
  const sets=[segmentSet([dock]),segmentSet([{...dock}]),segmentSet([])]
  const outcomes=new Set()
  for(const settings of [generated,{mapType:'river'},{...generated,terrainKind:3},{mapType:'plains'},generated]){
    const river=settings.mapType==='river'
    for(const graph of sets)for(const blocked of [0,2,3]){
      const unit={x:10,z:12,order:{blocked}}
      const clear=p=>(settings.mapType!=='generated'||landSegment(settings,unit,p))&&graph.clear(unit,p,river)
      for(const end of [bank,dock,{x:10,z:-10},{x:0,z:16}])for(const next of [undefined,bank,{x:8,z:11}]){
        const nav={settings,river}
        const probe=graph.choice(nav,unit,end,next,true,false)
        assert.equal(probe,blocked>=3?SEARCH:next&&clear(next)?FOLLOW:clear(end)?DIRECT:SEARCH)
        for(const permit of [false,true]){
          const choice=graph.choice(nav,unit,end,next,false,permit)
          outcomes.add(choice)
          assert.equal(choice,clear(end)?DIRECT:next&&clear(next)?FOLLOW:permit?SEARCH:WAIT)
        }
      }
    }
  }
  assert.equal(outcomes.size,4)
})

test('generated marches exclude only the destination and its dock from the obstacle buffer',()=>{
  const settings={mapType:'generated',mapPlayers:2,mapSize:0,terrainKind:3,seed:42}
  const start={x:-12,z:0},dock={type:'dock',x:12,z:0},end={x:12,z:0,dock}
  const wall={type:'wall',x:0,z:0},graph=segmentSet([dock,wall])
  const path=terrainPath(settings,start,end,false,[[0,0,.7]])
  assert.ok(path?.length)
  assert.deepEqual(graph.landPath(settings,start,end),path)
  assert.deepEqual(graph.landPath(settings,start,dock),path)
  const copy={...dock}
  const other=terrainPath(settings,start,copy,false,[[12,0,2],[0,0,.7]])
  assert.notDeepEqual(other,path)
  assert.deepEqual(graph.landPath(settings,start,copy),other)
})

test('a detour keeps a valid lane, drops a blocked exit and yields when its own leg is blocked',()=>{
  const nav={settings:{mapType:'river'},river:true}
  const via={x:4,z:-10}
  const start=()=>({x:0,z:-10,order:{lane:.6,wideLane:0,laneExit:8,extendedExit:true,z:20,detour:[via]}})
  const free=segmentSet([]),exit=segmentSet([{type:'wall',x:0,z:12}])
  const blocked=segmentSet([{type:'wall',x:2,z:-10}])
  const unit=start()
  assert.equal(free.guidance(nav,unit),via)
  assert.equal(unit.order.wideLane,0)
  assert.equal(exit.guidance(nav,unit),via)
  assert.deepEqual(unit.order,{z:20,detour:[via]})
  const other=start()
  assert.deepEqual(blocked.guidance(nav,other),{x:0,z:12})
  assert.ok(!('detour' in other.order))
  other.z=12
  assert.equal(free.guidance(nav,other),null)
  assert.deepEqual(other.order,{z:20})
})

test('temporary detours select the current generated terrain when switching rooms',()=>{
  const graph=segmentSet([]),via={x:12,z:0}
  const results=new Set()
  for(const terrainKind of [1,3,1]){
    const settings={mapType:'generated',mapPlayers:2,mapSize:0,seed:42,terrainKind}
    const unit={x:-12,z:0,order:{z:12,detour:[via]}}
    const selected=graph.guidance({settings,river:false},unit)
    const valid=landSegment(settings,unit,via)
    results.add(valid)
    assert.equal(selected,valid?via:null)
    assert.equal('detour' in unit.order,valid)
  }
  assert.equal(results.size,2)
})
