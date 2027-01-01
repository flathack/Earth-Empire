import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,step} from '../src/sim.js'
import {kernel} from '../web/kernel.js'
import {worldSize,landing} from '../web/terrain-rules.js'
import {supplyPiers} from '../web/shore-sites.js'
import {checkSite} from '../web/construction.js'

function harbor(game,seat){
  worldSize(game.settings)
  const ptr=kernel.terrain_harbor(seat,game.housing>=2)
  if(!ptr)return null
  return Array.from(new Float64Array(kernel.memory.buffer,ptr,6))
}

for(const terrainKind of [0,1,4,5,6])test('atlas harbor on landscape '+terrainKind+' builds and delivers fish',()=>{
  const game=createGame(2,{profile:terrainKind%2?'AoC':'EE',mapType:'generated',terrainKind,mapSize:0,seed:42,startEpoch:4,stock:'deathmatch'})
  const [x,z,u,v,a,b]=harbor(game,0)
  assert.deepEqual(landing(game.settings,x,z),{x:u,z:v})
  const worker=game.entities.find(e=>e.owner===0&&e.type==='villager')
  const fish=game.entities.find(e=>e.type==='fish'&&e.x===a&&e.z===b)
  assert.ok(fish)
  assert.equal(command(game,0,{type:'build',kind:'dock',ids:[worker.id],x,z}),null)
  const dock=game.entities.at(-1)
  assert.deepEqual([dock.type,dock.x,dock.z],['dock',x,z])
  for(let i=0;i<650&&dock.buildLeft;i++)step(game)
  assert.equal(dock.buildLeft,0)
  assert.equal(command(game,0,{type:'train',kind:'boat',ids:[dock.id]}),null)
  for(let i=0;i<200&&game.entities.at(-1).type!=='boat';i++)step(game)
  const boat=game.entities.at(-1)
  assert.equal(boat.type,'boat')
  const food=game.players[0].food
  assert.equal(command(game,0,{type:'gather',ids:[boat.id],target:fish.id}),null)
  for(let i=0;i<450&&game.players[0].food===food;i++)step(game)
  assert.ok(game.players[0].food>food)
})

test('atlas suggestions pass authoritative build orders at every coastal start across all map sizes',()=>{
  let checked=0
  for(const terrainKind of [0,1,2,3,4,5,6])for(let mapSize=0;mapSize<kernel.terrain_size_count();mapSize++){
    for(const [count,seed] of [[2,0],[5,42],[8,4294967295]]){
      const game=createGame(count,{mapType:'generated',terrainKind,mapSize,seed,startEpoch:4,stock:'deathmatch'})
      assert.equal(harbor(game,count),null)
      for(let seat=0;seat<count;seat++){
        const plan=harbor(game,seat)
        if([2,3].includes(terrainKind)){assert.equal(plan,null);continue}
        const [x,z]=plan
        const displayed={x:Number(x.toFixed(2)),z:Number(z.toFixed(2))}
        const label=[terrainKind,mapSize,count,seed,seat].join('/')
        assert.equal(checkSite(game.entities,seat,'dock',displayed,game.settings).error,undefined,label)
        const worker=game.entities.find(e=>e.owner===seat&&e.type==='villager')
        // Each suggestion describes an untouched start, independent of other players' orders.
        const match=structuredClone(game)
        assert.equal(command(match,seat,{type:'build',kind:'dock',ids:[worker.id],x,z}),null,label)
        const site=match.entities.at(-1)
        assert.deepEqual([site.x,site.z],[x,z],label)
        checked++
      }
    }
  }
  assert.equal(checked,5*(2+5+8)*kernel.terrain_size_count())
})

for(const [climate,seed] of [42,2,7].entries())test('Titan coastal dock and launch follow Rust surface in climate '+climate,()=>{
  const game=createGame(2,{profile:'AoC',startEpoch:6,mapType:'generated',terrainKind:1,mapSize:7,stock:'deathmatch',seed})
  for(const seat of [0,1]){
    const [x,z,u,v]=harbor(game,seat)
    assert.equal(kernel.terrain_climate(),climate)
    assert.ok(kernel.terrain_height(x,z)>0)
    assert.ok(kernel.terrain_height(u,v)<0)
    assert.ok(kernel.terrain_surface(u,v,.4,true))
    assert.deepEqual(landing(game.settings,x,z),{x:u,z:v})
    const worker=game.entities.find(e=>e.owner===seat&&e.type==='villager')
    assert.equal(command(game,seat,{type:'build',kind:'dock',ids:[worker.id],x,z}),null)
    assert.deepEqual([game.entities.at(-1).x,game.entities.at(-1).z],[x,z])
  }
})

test('motor launches can leave and return to 600 atlas berths including the outer map edge',()=>{
  let checked=0
  for(const size of [0,2,8])for(const kind of [0,1,4,5,6])for(let seed=40;seed<=44;seed++){
    // Select the terrain through the regular host cache before using the WASM buffers.
    worldSize({mapType:'generated',terrainVersion:4,terrainKind:kind,mapSize:size,mapPlayers:8,seed})
    for(let i=0;i<8;i++){
      const label=[size,kind,seed,i].join('/')
      const ptr=kernel.terrain_harbor(i)
      assert.ok(ptr,label)
      const [x,z,u,v,a,b]=new Float64Array(kernel.memory.buffer,ptr,6)
      supplyPiers({entities:[]},i,{x,z})
      const route=(sx,sz,tx,tz,dock,guarded=true)=>{
        assert.ok(kernel.terrain_motor_service(sx,sz,tx,tz,dock,guarded)>=0,label)
        const [px,pz]=new Float64Array(kernel.memory.buffer,kernel.terrain_exit(),2)
        assert.ok(kernel.terrain_surface(px,pz,1.66,true),label)
        return [px,pz]
      }
      const old=route(u,v,x,z,true,false)
      const fish=route(...old,a,b,false,false)
      assert.ok(Math.hypot(fish[0]-a,fish[1]-b)<=.8,label)
      assert.deepEqual(route(...fish,x,z,true,false),old,label)
      const berth=route(u,v,x,z,true)
      const school=route(...berth,a,b,false)
      assert.ok(Math.hypot(school[0]-a,school[1]-b)<=.8,label)
      assert.deepEqual(route(...school,x,z,true),berth,label)
      checked++
    }
  }
  assert.equal(checked,600)
})

test('continental atlas berths allow the complete transport hull to turn and embark',()=>{
  let checked=0
  for(const terrainKind of [0,1,4,5,6])for(let seed=40;seed<=44;seed++){
    worldSize({mapType:'generated',terrainVersion:5,terrainKind,mapSize:8,mapPlayers:8,seed})
    for(let i=0;i<8;i++){
      const ptr=kernel.terrain_harbor(i,true)
      assert.ok(ptr)
      const [x,z]=new Float64Array(kernel.memory.buffer,ptr,6)
      supplyPiers({entities:[]},i,{x,z},true)
      assert.ok(kernel.terrain_ferry_berth(x,z))
      const [u,v]=new Float64Array(kernel.memory.buffer,kernel.terrain_exit(),2)
      assert.ok(kernel.terrain_surface(u,v,2.85,true))
      assert.ok(kernel.shore_transfer(u,v,x,z,false))
      assert.ok(kernel.motor_leg_clear(u,v,u,v))
      checked++
    }
  }
  assert.equal(checked,200)
})
