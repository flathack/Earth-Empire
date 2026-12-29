import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {recordFrom,replay} from '../src/replay.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {botCommands} from '../src/bot.js'
import {playerView,updateVision} from '../src/visibility.js'
import {checkSite} from '../web/construction.js'
import {marchSlots} from '../web/march.js'

function field(game=createGame(2,{mapType:'plains',seed:42})){
  const workers=game.entities.filter(e=>e.owner===0&&e.type==='villager').slice(0,2)
  const towns=game.entities.filter(e=>e.type==='town')
  game.entities=[...towns,...workers]
  towns.forEach((town,i)=>Object.assign(town,{x:-30,z:i?30:-30}))
  workers.forEach((worker,i)=>Object.assign(worker,{x:29+2*i,z:-11}))
  game.players[0].wood=400
  game.players[0].stone=100
  return {game,towns,workers,ids:workers.map(w=>w.id)}
}

test('plains formations cross anywhere without bridge lanes or forced bank offsets',()=>{
  const {game,workers,ids}=field()
  assert.equal(command(game,0,{type:'move',ids,x:30,z:11}),null)
  assert.ok(workers.every(w=>!w.order.lane))
  for(let i=0;i<120;i++){
    step(game)
    assert.ok(workers.every(w=>Math.abs(w.x-30)<2))
  }
  assert.ok(workers.every(w=>!w.order&&w.z>10))
  const slots=marchSlots(workers,30,0,Math.PI/2,false,game.settings)
  assert.equal(command(game,0,{type:'move',ids,x:30,z:0,heading:Math.PI/2}),null)
  for(const [i,w] of workers.entries()){
    assert.equal(w.order.x,slots[i].x)
    assert.equal(w.order.z,slots[i].z)
    assert.ok(w.order.x>28&&Math.abs(w.order.z)<2)
  }
  assert.equal(command(game,0,{type:'move',ids,x:51,z:0}),'position')
})

function blockedPath(z){
  const {game,workers,ids}=z===0?field():field(createGame(2))
  workers[1].z=z-11
  const cmd={type:'build',kind:'house',ids:[ids[0]],x:27,z}
  Object.assign(workers[0],{x:27,z})
  if(z===0)assert.equal(checkSite(game.entities,0,'house',cmd).error,'position')
  assert.ok(!checkSite(game.entities,0,'house',cmd,game.settings).error)
  assert.equal(command(game,0,cmd),null)
  for(let i=0;i<120;i++)step(game)
  const house=game.entities.find(e=>e.type==='house')
  assert.equal(house.hp,house.maxHp)
  assert.ok(!house.buildLeft)
  assert.equal(workers[0].z,z)
  // The first waypoint around the house coincides with the builder's exit.
  assert.equal(command(game,0,{type:'move',ids:[ids[1]],x:25,z:z+11}),null)
  return {game,workers,house}
}

function clearance(a,b,site){
  const dx=b.x-a.x,dz=b.z-a.z,x=site.x-a.x,z=site.z-a.z
  const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz||1)))
  return Math.hypot(x-dx*t,z-dz*t)
}

for(const [map,z] of [['plains',0],['river',20]])for(const version of [4,5])
test(map+' movement '+version+' restores a blocked house waypoint and replays the route',()=>{
  const {game,workers:[builder,walker],house}=blockedPath(z)
  game.movement=version
  assert.deepEqual([house.x,house.z,builder.x,builder.z,walker.x,walker.z],[27,z,29.25,z,31,z-11])
  const log=recordFrom(game,updateVision(game))
  let restored,arrival
  for(let i=1;i<=150;i++){
    const from={x:walker.x,z:walker.z}
    step(game)
    if(i===32){
      assert.equal(walker.order.blocked,3)
      const save=JSON.parse(JSON.stringify({version:1,seats:[null,null],game,replay:log}))
      checkSave(save)
      restored=save.game
    }else if(restored){
      step(restored)
      assert.deepEqual(restored,game)
      if(i===33)restored=JSON.parse(JSON.stringify(restored))
    }
    assert.deepEqual([builder.x,builder.z],[29.25,z])
    assert.ok(clearance(from,walker,house)>=2)
    if(version===5){
      assert.ok(clearance(from,walker,builder)>=.7)
      if(i===33)assert.equal(walker.order.detour.length,4)
      if(!walker.order)arrival??=i
    }
  }
  assert.deepEqual(replay(log,game.tick),game)
  if(version===5){
    assert.equal(arrival,77)
    assert.ok(Math.hypot(walker.x-25,walker.z-z-11)<=.01+1e-8)
    assert.equal(walker.order,null)
  }else{
    assert.ok(Math.abs(walker.x-29.011188425154455)<1e-9)
    assert.ok(Math.abs(walker.z-z+.769053772542104)<1e-9)
    assert.equal(walker.order.blocked,1)
  }
})

test('save and replay must agree on a supported movement version',()=>{
  for(const movement of [undefined,1,2,3,4,5,6,7,8,0,9,4.5,'5',null]){
    const game=createGame(2)
    if(movement===undefined)delete game.movement
    else game.movement=movement
    const data={version:1,seats:[null,null],game,replay:recordFrom(game,[])}
    if([undefined,1,2,3,4,5,6,7,8].includes(movement))checkSave(data)
    else assert.throws(()=>checkSave(data),IncompatibleSave)
    data.replay.initial.game.movement=movement===4?5:4
    assert.throws(()=>checkSave(data),IncompatibleSave)
  }
})

test('computer can place barracks on the plains midline using its own view',()=>{
  const {game,towns,workers}=field()
  Object.assign(towns[0],{x:27,z:8})
  workers.forEach((w,i)=>Object.assign(w,{x:26+i,z:4}))
  game.entities.push({id:game.nextId++,type:'berries',x:35,z:8,hp:600,owner:-1})
  const view=playerView(game,0,updateVision(game)[0])
  const cmd=botCommands(view,0).find(c=>c.kind==='barracks')
  assert.equal(cmd.z,0)
  assert.equal(command(game,0,cmd),null)
})
