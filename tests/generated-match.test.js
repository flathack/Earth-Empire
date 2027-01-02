import {chooseContact} from '../src/behaviour.js'
import {supplyPiers,shoreObserver} from '../web/shore-sites.js'
import {kernel} from '../web/kernel.js'
import {marineCommand} from '../src/fishing.js'
import test from 'node:test'
import {Group,MeshBasicMaterial,Matrix4,Vector3} from 'three'
import {checkSite,footprint} from '../web/construction.js'
import {foundationPlan,supports} from '../web/foundation.js'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createGame,step,command,hostile} from '../src/sim.js'
import {updateVision,canTarget,playerView} from '../src/visibility.js'
import {checkSave,saveMatch} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checkpoint} from '../src/replay.js'
import {terrainHeight,landPoint,boatPoint,landing,worldSize} from '../web/terrain-rules.js'

const options={mapType:'generated',terrainKind:1,mapSize:2,seed:42}
function room(game){
  const fog=updateVision(game)
  return {version:1,game,fog,seats:[null,null],replay:recordFrom(game,fog)}
}
function tick(data){
  step(data.game)
  data.fog=updateVision(data.game,data.fog)
  checkpoint(data)
}
function order(data,cmd){
  assert.ok(canTarget(data.game,data.fog[0],cmd))
  assert.equal(command(data.game,0,cmd),null)
  recordOrder(data,0,data.replay.orders.length+1,cmd)
}
function restore(t,data){
  const dir=mkdtempSync(join(tmpdir(),'generated-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'match.json')
  saveMatch(file,data)
  const loaded=JSON.parse(readFileSync(file,'utf8'))
  checkSave(loaded)
  return loaded
}
test('interleaved maps keep distinct bounds and generated saves reject incompatible versions',t=>{
  const a=createGame(2,options),b=createGame(2,{...options,mapSize:5,terrainKind:3,seed:0xffffffff})
  assert.equal(worldSize(b.settings),448)
  assert.equal(landPoint(a.settings,0,0),false)
  assert.equal(landPoint(b.settings,0,0),true)
  assert.equal(landPoint(a.settings,150,0),false)
  assert.equal(landPoint(b.settings,150,0),true)
  const data=restore(t,room(a))
  for(const field of ['mapPlayers','mapSize','terrainKind','seed','terrainVersion','resourceVersion']){
    const bad=structuredClone(data)
    bad.game.settings[field]++
    assert.throws(()=>checkSave(bad),/Karte/)
    assert.throws(()=>createGame(2,{...options,[field]:-1}))
  }
  assert.throws(()=>createGame(2,{...options,mapPlayers:3}))
  assert.throws(()=>createGame(2,{mapType:'river',mapSize:0}))
})
for(const rule of [{},{footPace:1}])test('a saved march detours around an inland sea and cannot cross between islands, pace '+(rule.footPace??0),t=>{
  const data=room({...createGame(2,options),...rule}),unit=data.game.entities[6]
  const move={type:'move',ids:[unit.id],x:68.64,z:10}
  assert.equal(command(data.game,0,{...move,x:0,z:0}),'position')
  order(data,move)
  tick(data)
  assert.ok(unit.order.path.length>0)
  const loaded=restore(t,data)
  for(let i=0;i<500;i++){
    tick(data);tick(loaded)
    assert.ok(landPoint(data.game.settings,unit.x,unit.z,.35))
  }
  assert.ok(Math.hypot(unit.x-move.x,unit.z-move.z)<.02)
  assert.deepEqual(loaded.game,data.game)
  assert.deepEqual(replay(loaded.replay,loaded.game.tick),loaded.game)
  const island={...createGame(2,{...options,terrainKind:6}),...rule}
  const start=island.entities[6]
  const {x,z}=start
  assert.equal(command(island,0,move),null)
  step(island)
  assert.equal(start.order,null)
  assert.deepEqual([start.x,start.z],[x,z])
})
test('free placement uses exact coordinates beyond the former 50 metre edge',()=>{
  const game=createGame(2,options)
  const site={type:'build',kind:'house',ids:[3],x:-62.51732,z:-8.3611}
  assert.equal(command(game,0,{...site,x:0,z:0}),'position')
  assert.equal(command(game,0,site),null)
  const house=game.entities.at(-1)
  assert.deepEqual([house.x,house.z],[site.x,site.z])
  for(let i=0;i<200;i++)step(game)
  assert.equal(house.buildLeft,0)
})
for(const profile of ['EE','AoC'])test(profile+' shoreline dock trains a boat, catches and unloads after reload',t=>{
  const data=room(createGame(2,{...options,profile}))
  const {game}=data
  const site={type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78}
  assert.equal(command(game,0,{...site,x:0,z:0}),'shore')
  order(data,site)
  const dock=game.entities.at(-1)
  for(let i=0;i<200&&dock.buildLeft;i++)tick(data)
  assert.equal(dock.buildLeft,0)
  order(data,{type:'train',kind:'boat',ids:[dock.id]})
  for(let i=0;i<200&&game.entities.at(-1).type!=='boat';i++)tick(data)
  const boat=game.entities.at(-1),fish=game.entities.find(e=>e.type==='fish')
  assert.equal(boat.type,'boat')
  assert.equal(command(game,0,{type:'move',ids:[boat.id],x:dock.x,z:dock.z}),'water')
  order(data,{type:'gather',ids:[boat.id],target:fish.id})
  for(let i=0;i<200&&!boat.load;i++)tick(data)
  assert.ok(boat.load)
  const loaded=restore(t,data),food=game.players[0].food
  for(let i=0;i<200;i++){
    tick(data);tick(loaded)
    assert.ok(boatPoint(game.settings,boat.x,boat.z))
    assert.ok(terrainHeight(game.settings,boat.x,boat.z)<0)
  }
  assert.ok(game.players[0].food>food)
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

for(const [kind,x,z] of [['house',-56.281,10.107],['dock',-52.65,4.78]]){
  test(kind+' supports cover the slope and match preview after reload',t=>{
    const data=room(createGame(2,options)),{game}=data
    const plan=foundationPlan(game.settings,kind,x,z)
    const {side,ground,level,bottom,angle}=plan
    let low=Infinity,high=-Infinity
    for(let i=0;i<=200;i++)for(let j=0;j<=200;j++){
      const y=ground(side*(i/100-1),kind==='dock'?-2.45+4.25*j/200:side*(j/100-1))
      low=Math.min(low,y)
      high=Math.max(high,y)
    }
    assert.ok(high-ground(0,0)>.5)
    assert.ok(high<level&&bottom<low)
    if(kind==='dock'){
      const exit=landing(game.settings,x,z)
      assert.ok(boatPoint(game.settings,exit.x,exit.z))
      assert.ok(landPoint(game.settings,2*x-exit.x,2*z-exit.z,.35))
      assert.ok(Math.hypot(exit.x-x+3.5*Math.sin(angle),exit.z-z+3.5*Math.cos(angle))<1e-8)
      assert.ok(ground(0,-3.5)<0&&ground(0,3.5)>0)
    }
    const preview=supports(kind,new MeshBasicMaterial()),ghost=new Group()
    preview.place(game.settings,ghost,{x:x+.7,z:z-.9})
    preview.place(game.settings,ghost,{x,z})
    order(data,{type:'build',kind,x,z,ids:[3]})
    const site=game.entities.at(-1)
    for(let i=0;i<200&&site.buildLeft;i++)tick(data)
    assert.equal(site.buildLeft,0)
    const loaded=restore(t,data)
    const saved=loaded.game.entities.find(e=>e.id===site.id)
    assert.deepEqual([saved.x,saved.z],[x,z])
    assert.deepEqual(replay(loaded.replay,game.tick),game)
    const base=supports(kind),node=new Group()
    base.place(loaded.game.settings,node,saved)
    assert.deepEqual([ghost.position.y,node.position.y,ghost.rotation.y,node.rotation.y],[level,level,angle,angle])
    assert.ok(base.count>0&&base.count<=base.instanceMatrix.count)
    assert.equal(base.count,preview.count)
    const matrices=mesh=>mesh.instanceMatrix.array.slice(0,16*mesh.count)
    assert.deepEqual(matrices(base),matrices(preview))
  })
}
test('large rooms preserve exact building sites, bounds and replay after loading',t=>{
  for(const [mapSize,width] of [[6,768],[7,1024],[8,2048],[9,3072]]){
    const data=room(createGame(2,{...options,mapSize,terrainKind:3}))
    const {game}=data
    assert.equal(worldSize(game.settings),width)
    const site={type:'build',kind:'house',ids:[3],x:-.33*width+6.12268,z:-8.3611}
    assert.ok(site.x < -224)
    if(mapSize>=8){
      // A berry bush about 2.13 m away now intersects the larger foundation.
      assert.equal(command(game,0,site),'occupied')
      site.x+=7
    }
    order(data,site)
    assert.equal(command(game,0,{type:'move',ids:[7],x:width/2+.001,z:0}),'position')
    tick(data)
    const loaded=restore(t,data)
    const house=loaded.game.entities.at(-1)
    assert.deepEqual([house.type,house.x,house.z],['house',site.x,site.z])
    assert.deepEqual(replay(loaded.replay,loaded.game.tick),loaded.game)
  }
  for(const mapSize of [8.5,10,2**32])assert.throws(()=>createGame(2,{...options,mapSize}),RangeError)
})

test('saved precision rules preserve diagonal attacks, old rooms retain cell sight',t=>{
  for(const exact of [true,false]){
    const game=createGame(2,{...options,mapSize:7,terrainKind:3})
    assert.equal(game.contactVision,1)
    if(!exact)delete game.contactVision
    const [a,b]=[0,1].map(owner=>game.entities.find(e=>e.type==='soldier'&&e.owner===owner))
    Object.assign(a,{x:-.25,z:-.25})
    Object.assign(b,{x:.25,z:.25})
    const data=room(game)
    const cmd={type:'attack',target:b.id,ids:[a.id]}
    assert.equal(canTarget(game,data.fog[0],cmd,0),exact)
    if(exact)order(data,cmd)
    tick(data)
    const loaded=restore(t,data)
    assert.deepEqual(replay(loaded.replay,game.tick),game)
    const broken=structuredClone(loaded)
    broken.game.contactVision=exact?2:1
    assert.throws(()=>checkSave(broken),/Sichtversion/)
  }
})

test('eight seats resume staggered long marches with waypoints and replay older matches',t=>{
  for(const paced of [3,2,1,0]){
    const game=createGame(8,{...options,mapSize:7})
    assert.equal(game.marchRouting,3)
    if(paced)game.marchRouting=paced
    if(!paced)delete game.marchRouting
    const soldiers=game.players.map((_,owner)=>{
      const unit=game.entities.find(e=>e.owner===owner&&e.type==='soldier')
      return Object.assign(unit,{x:-365,z:owner*5-17})
    })
    const data=room(game)
    data.seats=game.players.map(()=>null)
    for(const {owner,id,z} of soldiers){
      for(const append of [false,true]){
        const cmd={type:'move',ids:[id],x:append?380:365.375,z:z-.375,append}
        assert.equal(command(game,owner,cmd),null)
        recordOrder(data,owner,data.replay.orders.length+1,cmd)
      }
    }
    tick(data)
    for(const u of soldiers){
      assert.equal(u.order.waypoints.length,1)
      if(paced===3&&u.owner<4&&u.order.routeSlices){
        assert.equal(u.order.routeSlices,1)
        assert.equal(u.x,-365)
        assert.equal(u.order.path,undefined)
      }else if(!paced||u.owner<4)assert.ok(u.order.path.length>300)
      else {
        assert.equal(u.x,-365)
        assert.equal(u.order.path,undefined)
        assert.equal(u.order.blocked,undefined)
      }
    }
    const loaded=restore(t,data)
    const broken=structuredClone(loaded)
    broken.game.marchRouting=paced?4:1
    assert.throws(()=>checkSave(broken),/Marschversion/)
    if(paced===3){
      assert.ok(soldiers.some(u=>u.order.routeSlices===1))
      const corrupt=structuredClone(loaded)
      corrupt.game.entities.find(e=>e.order?.routeSlices).order.routeSlices=32
      assert.throws(()=>checkSave(corrupt),/Marschfortschritt/)
      for(const u of soldiers){
        const view=playerView(game,u.owner,data.fog[u.owner])
        const cmd=view.entities.find(e=>e.id===u.id).order
        assert.equal(cmd.path,undefined)
        assert.equal(cmd.routeSlices,undefined)
        assert.equal(cmd.x,365.375)
        assert.equal(cmd.waypoints.length,1)
      }
      // Drop both terrain caches before continuing from the saved cursor.
      for(const seed of [99,100])worldSize({...game.settings,seed})
    }
    for(let i=0;i<(paced===3?3:1);i++){
      tick(loaded)
      tick(data)
      assert.deepEqual(loaded.game,game)
    }
    assert.deepEqual(replay(loaded.replay,game.tick),game)
    assert.ok(soldiers.every(u=>u.order.path.length>300&&u.order.waypoints.length===1))
  }
})

test('shared march stacks survive reload, cancellation and individual retargeting',t=>{
  const game=createGame(2,{...options,mapSize:7})
  const base=game.entities.find(e=>e.type==='soldier'&&e.owner===0)
  const units=Array.from({length:8},(_,i)=>({...base,id:game.nextId++,x:-365+i%4*1.65,z:Math.floor(i/4)*1.65}))
  game.entities.push(...units)
  const data=room(game)
  order(data,{type:'move',ids:units.map(e=>e.id),x:365.375,z:-.375})
  for(let i=0;i<3&&!units[0].order.path;i++)tick(data)
  assert.ok(units.every(e=>e.order.path.length>300))
  const [leader,other,stopped,redirected]=units
  assert.notEqual(other.order.path,leader.order.path)
  assert.ok(other.order.path.includes(leader.order.path[100]))
  const loaded=restore(t,data)
  for(const entry of [data,loaded]){
    order(entry,{type:'stop',ids:[stopped.id]})
    order(entry,{type:'move',ids:[redirected.id],x:-380.25,z:15.125})
    for(let i=0;i<5;i++)tick(entry)
  }
  assert.equal(stopped.order,null)
  assert.equal(redirected.order.x,-380.25)
  assert.equal(redirected.order.path,undefined)
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)

  // A new building midway through a follower's connector invalidates that
  // leg without changing another order or losing a fractional target.
  const goal=units[7].order,unit=units[7],next=goal.path.at(-1)
  const house={id:game.nextId++,owner:0,type:'house',hp:100,maxHp:100,queue:[],buildLeft:0,
    x:(unit.x+next.x)/2,z:(unit.z+next.z)/2}
  assert.ok(Math.hypot(unit.x-house.x,unit.z-house.z)>3)
  game.entities.push(house)
  const previous=goal.path
  const before=[unit.x,unit.z]
  for(let i=0;i<6&&goal.path===previous;i++){
    tick(data)
    if(goal.path===previous)assert.deepEqual([unit.x,unit.z],before)
  }
  assert.equal(unit.order,goal)
  assert.notEqual(goal.path,previous)
  assert.ok(goal.path.length>300)
})

test('two squads reach all 32 free formation slots around the inland sea',()=>{
  const game=createGame(2,{...options,mapSize:7})
  const base=game.entities.find(e=>e.type==='soldier'&&e.owner===0)
  const units=Array.from({length:32},(_,i)=>({...base,id:game.nextId++,x:-365+i%6*1.65,z:Math.floor(i/6)*1.65}))
  game.entities=game.entities.filter(e=>e.type==='town').concat(units)
  assert.equal(command(game,0,{type:'move',ids:units.map(u=>u.id),x:365.375,z:-.375}),null)
  const goals=units.map(u=>({...u.order}))
  for(let i=0;i<3000&&units.some(u=>u.order);i++)step(game)
  for(const [i,unit] of units.entries()){
    assert.equal(unit.order,null)
    assert.ok(Math.hypot(unit.x-goals[i].x,unit.z-goals[i].z)<.010001)
  }
})

test('rotating at a fixed point refits the same apron supports on a generated shore',()=>{
  const {settings}=createGame(2,options)
  const x=-64.79167,z=-10.8637
  const mesh=supports('airfield',new MeshBasicMaterial(),3),ghost=new Group()
  const heights=new Set()
  for(const yaw of [0,.517,Math.PI/2,-.913,0]){
    const plan=foundationPlan(settings,'airfield',x,z,true,yaw)
    mesh.place(settings,ghost,{x,z,runway:{version:1,yaw}})
    assert.equal(ghost.position.y,plan.level)
    assert.equal(plan.angle,yaw)
    heights.add(plan.level)
    for(let i=-100;i<=100;i++)for(const v of [.26,1.06,1.86]){
      const ground=plan.ground(i/10,v)
      assert.ok(ground<plan.level&&ground>plan.bottom)
    }
  }
  assert.ok(heights.size>1)
})

for(const mapSize of [8,9])test('all eight starts fit residential districts and airstrips on size '+mapSize,()=>{
  for(const profile of ['EE','AoC']){
    const game=createGame(8,{...options,profile,terrainKind:3,mapSize,startEpoch:10})
    const towns=game.entities.filter(e=>e.type==='town')
    assert.equal(game.aviation,4)
    assert.equal(towns.length,8)
    for(const town of towns){
      const {owner}=town
      const worker=game.entities.find(e=>e.type==='villager'&&e.owner===owner)
      for(const [kind,radius] of [['house',11],['airfield',32]]){
        let built=false
        for(let i=0;i<64;i++){
          const x=town.x+radius*Math.cos(i*.5)+.011,z=town.z+radius*Math.sin(i*.5)+.123
          // Run parallel to the tangent around the settlement so neither
          // wing of the 100 m strip needs to cross its own town centre.
          const heading=kind==='airfield'?{runway:{version:1,yaw:-(i*.5+Math.PI/2)%Math.PI}}:{}
          const error=command(game,owner,{type:'build',kind,x,z,...heading,ids:[worker.id]})
          if(error==='occupied'||error==='position')continue
          assert.equal(error,null)
          assert.ok(Math.max(Math.abs(x),Math.abs(z))>512)
          assert.ok(game.entities.some(e=>e.type===kind&&e.owner===owner&&e.x===x&&e.z===z))
          built=true
          break
        }
        assert.ok(built,profile+' '+kind+' '+owner)
      }
      // Fund a second neighbourhood inland. Keep a central street clear
      // and leave all earlier foundations in place, including the runway.
      Object.assign(game.players[owner],{wood:2000,stone:2000})
      const angle=Math.atan2(-town.z,-town.x),c=Math.cos(angle),s=Math.sin(angle)
      let plots=0
      for(const depth of [70,80,90,100,110,120]){
        for(const offset of [-16,-6,6,16]){
          const x=town.x+c*depth-s*offset,z=town.z+s*depth+c*offset
          const error=command(game,owner,{type:'build',kind:'house',x,z,ids:[worker.id]})
          if(error==='occupied'||error==='position')continue
          assert.equal(error,null)
          plots++
        }
      }
      assert.equal(game.entities.filter(e=>e.owner===owner&&e.type==='house').length,1+plots)
      assert.ok(plots>=16,profile+' seat '+owner+' only fits '+plots+' houses')
    }
  }
})

test('continental runway checks both edges, crossed strips, map border and old layouts',()=>{
  const game=createGame(2,{...options,mapSize:8,terrainKind:3,startEpoch:10})
  const plot=(type,x,z,yaw=0)=>({type,x,z,owner:0,hp:1,...type==='airfield'?{runway:{version:1,yaw}}:{}})
  const check=(site,entities=[],version=4)=>checkSite(entities,0,site.type,site,game.settings,Infinity,version).error
  const field=plot('airfield',0,0)
  for(const sign of [-1,1]){
    const corner=plot('house',sign*49.9,8.2)
    assert.equal(check(field,[corner]),'occupied')
    assert.equal(check(corner,[field]),'occupied')
    assert.equal(check(corner,[field],3),undefined)
    assert.equal(check(plot('airfield',sign*980,0)),'position')
    assert.equal(check(plot('airfield',sign*980,0),[],3),undefined)
    assert.equal(check(plot('airfield',0,sign*980,Math.PI/2)),'position')
  }
  const coast=createGame(2,{...options,mapSize:8,startEpoch:10})
  const shore=plot('airfield',-542,0)
  assert.ok(terrainHeight(coast.settings,-493,4)<0)
  assert.equal(checkSite([],0,'airfield',shore,coast.settings,Infinity,3).error,undefined)
  assert.equal(checkSite([],0,'airfield',shore,coast.settings,Infinity,4).error,'position')
  const crossed=plot('airfield',33,38,Math.PI/2)
  assert.equal(check(field,[crossed]),'occupied')
  assert.equal(check(crossed,[field]),'occupied')
  assert.equal(check(field,[crossed],3),undefined)
  const ghost=new Group(),base=supports('airfield',new MeshBasicMaterial(),4)
  for(const yaw of [0,.713,-1.25]){
    const plan=foundationPlan(game.settings,'airfield',0,0,true,yaw,4)
    base.place(game.settings,ghost,{...field,runway:{version:1,yaw}})
    assert.equal(ghost.position.y,plan.level)
    for(let i=-50;i<=50;i++)for(const z of [.26,4.26,8.26]){
      const ground=plan.ground(i,z)
      assert.ok(ground<plan.level&&ground>plan.bottom)
    }
  }
})

test('old and new continental saves replay their original runway revision',t=>{
  for(const aviation of [3,4]){
    const game=createGame(2,{...options,terrainKind:3,mapSize:8,startEpoch:10})
    game.aviation=aviation
    const data=room(game)
    const cmd={type:'build',kind:'airfield',ids:[3],x:-678.3585495931694,z:-11.607361411981165,
      runway:{version:1,yaw:-2.9292036732051034}}
    assert.equal(command(game,0,cmd),'occupied')
    cmd.z-=5
    order(data,cmd)
    tick(data)
    const loaded=restore(t,data)
    assert.equal(loaded.game.aviation,aviation)
    assert.equal(playerView(game,0,data.fog[0]).aviation,aviation)
    assert.deepEqual(replay(loaded.replay,game.tick),game)
  }
})

test('public building foundations stay inside their build circle on slopes',()=>{
  const {settings}=createGame(2,options)
  const point={x:-56.281,z:10.107}
  for(const kind of ['hospital','temple','university','granary','farm','colosseum']){
    const plan=foundationPlan(settings,kind,point.x,point.z)
    const preview=supports(kind,new MeshBasicMaterial()),base=supports(kind)
    for(const mesh of [preview,base]){
      const node=new Group()
      mesh.place(settings,node,point)
      assert.equal(node.position.y,plan.level)
      assert.ok(mesh.count>=2&&mesh.count<=mesh.instanceMatrix.count)
      const matrix=new Matrix4(),pos=mesh.geometry.attributes.position
      let min=Infinity,max=-Infinity
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix)
        for(let v=0;v<pos.count;v++){
          const p=new Vector3().fromBufferAttribute(pos,v).applyMatrix4(matrix)
          assert.ok(Math.hypot(p.x,p.z)<=plan.side+1e-6)
          if(kind==='colosseum')assert.ok(Math.hypot(p.x,p.z/.81)<=plan.side+1e-6)
          min=Math.min(min,p.y)
          max=Math.max(max,p.y)
        }
      }
      assert.ok(Math.abs(plan.level+min-plan.bottom)<1e-5&&max>=0)
    }
    assert.equal(base.count,preview.count)
    assert.deepEqual(base.instanceMatrix.array,preview.instanceMatrix.array)
  }
})

for(const profile of ['EE','AoC'])test(profile+' motor launch preserves its coastal detour through save and replay',t=>{
  const data=room(createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'}))
  const {game}=data
  assert.equal(game.fishing,7)
  const run=(cmd,n)=>{
    order(data,cmd)
    for(let i=0;i<n;i++)tick(data)
  }
  run({type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78},180)
  const ids=[game.entities.at(-1).id]
  run({type:'train',kind:'boat',ids},100)
  for(let i=0;i<4;i++)run({type:'upgrade',kind:'boat',ids},100)
  const boat=game.entities.at(-1)
  assert.equal(boat.level,4)
  const move={type:'move',ids:[boat.id],x:-32.875,z:-37}
  run(move,3)
  assert.ok(boat.order.path.length>0)
  const savedOrder=structuredClone(boat.order)
  const incompatible=structuredClone(data)
  incompatible.game.fishing=1
  assert.throws(()=>checkSave(incompatible),/Fischfangversion/)
  const unsafe={...move,x:6,z:-49}
  assert.equal(command(game,0,unsafe),'water')
  assert.deepEqual(boat.order,savedOrder)
  const legacy=structuredClone(game)
  legacy.fishing=1
  assert.equal(command(legacy,0,unsafe),null)
  assert.deepEqual(legacy.entities.at(-1).order,{type:'move',x:6,z:-49})
  const loaded=restore(t,data)
  for(let i=0;i<500&&boat.order;i++){tick(data);tick(loaded)}
  assert.equal(boat.order,null)
  assert.deepEqual([boat.x,boat.z],[move.x,move.z])
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

for(const profile of ['EE','AoC'])for(const rank of [0,1,2,3,4])
test(profile+' fishing boats at level '+rank+' launch, fish, reload on return and deliver at a clear berth',t=>{
  const data=room(createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'}))
  const {game}=data
  function until(done,n=250){
    for(let i=0;i<n&&!done();i++)tick(data)
    assert.ok(done())
  }
  order(data,{type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78})
  const dock=game.entities.at(-1),ids=[dock.id]
  until(()=>!dock.buildLeft)
  for(let level=1;level<=rank;level++){
    order(data,{type:'upgrade',kind:'boat',ids})
    until(()=>game.players[0].boatLevel===level)
  }
  order(data,{type:'train',kind:'boat',ids})
  until(()=>game.entities.at(-1).type==='boat')
  const boat=game.entities.at(-1),school=game.entities.find(e=>e.type==='fish')
  const start=[boat.x,boat.z],food=game.players[0].food,stock=school.hp
  assert.ok(Math.abs(boat.x+47.49)<1e-8)
  assert.equal(boat.level??0,rank)
  assert.equal(command(game,0,{type:'move',ids:[boat.id],x:6,z:-49}),'water')
  order(data,{type:'gather',ids:[boat.id],target:school.id})
  assert.ok(Math.hypot(boat.order.portX-school.x,boat.order.portZ-school.z)<=.8)
  assert.notDeepEqual([boat.order.portX,boat.order.portZ],[school.x,school.z])
  until(()=>boat.order.returning)
  tick(data)
  assert.deepEqual([boat.order.portX,boat.order.portZ],start)
  assert.ok(boat.load>0)
  const loaded=restore(t,data)
  for(let i=0;i<100&&game.players[0].food===food;i++){tick(data);tick(loaded)}
  assert.ok(game.players[0].food>food)
  assert.equal(game.players[0].food-food,stock-school.hp)
  assert.equal(boat.load,0)
  assert.deepEqual([boat.x,boat.z],start)
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
  until(()=>boat.load>0)
  order(data,{type:'unload',ids:[boat.id],target:dock.id})
  until(()=>!boat.order)
  assert.deepEqual([boat.x,boat.z],start)
  assert.equal(game.players[0].food-food,stock-school.hp)
})

for(const profile of ['EE','AoC'])for(const revision of [5,6])
test(profile+' shallow docks stay buildable but never charge for a stranded boat, revision '+revision,t=>{
  const game=createGame(2,{profile,mapType:'generated',terrainKind:4,mapSize:0,seed:44,startEpoch:13,stock:'deathmatch'})
  game.fishing=revision
  const data=room(game)
  function until(done){
    for(let i=0;i<500&&!done();i++)tick(data)
    assert.ok(done())
  }
  function dock(x,z){
    order(data,{type:'build',kind:'dock',ids:[3],x,z})
    const site=game.entities.at(-1)
    until(()=>!site.buildLeft)
    return site
  }
  const shallow=dock(-7.95,-58.24),deep=dock(-3.5,-58.5)
  const train={type:'train',kind:'boat',ids:[shallow.id]}
  const upgrade={type:'upgrade',kind:'boat',ids:[deep.id]}
  const player=game.players[0]
  if(revision===6){
    const before=structuredClone(game)
    assert.equal(command(game,0,train),'fishingBerth')
    assert.equal(command(game,0,{...train,type:'trainFive',version:1}),'fishingBerth')
    assert.deepEqual(game,before)
  }
  for(let n=1;n<=2;n++){
    order(data,upgrade)
    until(()=>player.boatLevel===n)
  }
  const denied=(cmd,error)=>{
    const before=structuredClone(game)
    assert.equal(command(game,0,cmd),error)
    assert.deepEqual(game,before)
  }
  const reason=revision===6?'fishingBerth':'berth'
  if(revision===5){
    order(data,train)
    denied(upgrade,'berthQueue')
    until(()=>!shallow.queue.length)
  }else denied(train,reason)
  order(data,upgrade)
  denied(train,reason)
  until(()=>player.boatLevel===3)
  denied(train,reason)
  denied({...train,type:'trainFive',version:1},reason)
  const old=structuredClone(game)
  old.fishing=3
  assert.equal(command(old,0,train),null)
  const ferry={...train,kind:'transport'}
  denied(ferry,'ferryBerth')
  denied({...train,kind:'warRaft'},'warshipBerth')
  const former=structuredClone(game)
  former.transport=5
  assert.equal(command(former,0,ferry),null)
  // The neighbouring shallow pier occupies the only viable lateral berth.
  const motor={...train,ids:[deep.id]}
  denied(motor,reason)
  const legacy=structuredClone(game)
  legacy.fishing=4
  assert.equal(command(legacy,0,motor),null)
  for(let i=0;i<200&&legacy.entities.find(e=>e.id===deep.id).queue.length;i++)step(legacy)
  assert.ok(legacy.entities.some(e=>e.type==='boat'&&e.level===3&&Math.hypot(e.x-deep.x,e.z-deep.z)<6))
  const loaded=restore(t,data)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

const arenaOptions={mapType:'generated',terrainKind:3,mapSize:8,startEpoch:14,seed:42,stock:'deathmatch'}
const arenaOrder={type:'build',kind:'colosseum',x:-652.59,z:-1.59,ids:[3,4,5,6]}
test('continental towns and barracks clear all eight rotating camps on all seven landscapes',()=>{
  for(let terrainKind=0;terrainKind<7;terrainKind++){
    const game=createGame(8,{...arenaOptions,terrainKind})
    const camps=game.entities.filter(e=>e.type==='barracks'||e.type==='town')
    assert.equal(camps.length,16)
    for(const site of camps){
      assert.equal(footprint(site),6)
      const others=game.entities.filter(e=>e!==site)
      assert.equal(checkSite(others,site.owner,site.type,site,game.settings,Infinity,game.aviation,game.wonders,game.housing).error,undefined)
      for(const e of others.filter(e=>e.owner===site.owner))
        assert.ok(Math.hypot(site.x-e.x,site.z-e.z)>=6+footprint(e))
    }
  }
})

for(const [kind,unit,epoch,since] of [['archery','bowman',3,7],['stable','horseman',3,8],['siege','ram',4,8]])
for(const revision of [since-1,since])test('continental '+kind+' training and replay in housing revision '+revision,t=>{
  const game=createGame(2,{...arenaOptions,startEpoch:epoch})
  game.housing=revision
  const data=room(game)
  order(data,{...arenaOrder,kind})
  const site=game.entities.at(-1),r=revision===since?6:2
  assert.deepEqual([site.x,site.z,footprint(site)],[arenaOrder.x,arenaOrder.z,r])
  const adjacent={...arenaOrder,kind,x:site.x+7}
  assert.equal(checkSite(game.entities,0,kind,adjacent,game.settings,Infinity,game.aviation,game.wonders,revision).error??null,revision===since?'occupied':null)
  if(revision===since)assert.equal(command(game,0,adjacent),'occupied')
  for(let i=0;i<500&&site.buildLeft;i++)tick(data)
  assert.equal(site.buildLeft,0)
  const id=game.nextId
  order(data,{type:'train',kind:unit,ids:[site.id]})
  for(let i=0;i<300&&site.queue.length;i++)tick(data)
  const recruit=game.entities.find(e=>e.id===id)
  assert.equal(recruit.unit,unit)
  assert.ok(Math.hypot(recruit.x-site.x,recruit.z-site.z)>=r+footprint(recruit))
  const loaded=restore(t,data)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
  loaded.game.entities.find(e=>e.id===site.id).housing=revision===since?undefined:2
  assert.throws(()=>checkSave(loaded),/Gebäudegrundriss/)
})

for(const revision of [1,2])test('continental barracks placement, training and replay in housing revision '+revision,t=>{
  const game=createGame(2,arenaOptions)
  game.housing=revision
  for(const e of game.entities)if(e.type==='town')delete e.housing
  if(revision===1){
    for(const e of game.entities)delete e.housing
  }
  const data=room(game)
  const build={...arenaOrder,kind:'barracks'}
  order(data,build)
  const site=game.entities.at(-1),r=revision===2?6:2
  assert.equal(footprint(site),r)
  for(let i=0;i<500&&site.buildLeft;i++)tick(data)
  assert.equal(site.buildLeft,0)
  const before=game.nextId
  order(data,{type:'train',kind:'soldier',ids:[site.id]})
  for(let i=0;i<300&&site.queue.length;i++)tick(data)
  const recruit=game.entities.find(e=>e.id===before)
  assert.equal(recruit.type,'soldier')
  assert.ok(Math.hypot(recruit.x-site.x,recruit.z-site.z)>=r+footprint(recruit))
  const loaded=restore(t,data)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
  loaded.game.entities.find(e=>e.id===site.id).housing=revision===2?undefined:2
  assert.throws(()=>checkSave(loaded),/Kaserne/)
})

for(const kind of ['hospital','temple','university'])test('continental '+kind+' footprint survives fog, loading and replay',t=>{
  for(const revision of [2,3]){
    const game=createGame(2,arenaOptions)
    game.housing=revision
    for(const e of game.entities)if(e.type==='town')delete e.housing
    const data=room(game)
    order(data,{...arenaOrder,kind})
    const site=game.entities.at(-1),large=revision===3
    assert.equal(footprint(site),large?6:2)
    const view=playerView(game,0,data.fog[0])
    assert.equal(view.entities.find(e=>e.id===site.id).housing,large?2:undefined)
    const nearby={...arenaOrder,kind,x:site.x+8}
    const blocked=checkSite(view.entities,0,kind,nearby,game.settings,Infinity,game.aviation,game.wonders,revision)
    assert.equal(blocked.error,large?'occupied':undefined)
    tick(data)
    const loaded=restore(t,data)
    assert.deepEqual(replay(loaded.replay,game.tick),game)
    loaded.game.entities.find(e=>e.id===site.id).housing=large?undefined:2
    assert.throws(()=>checkSave(loaded),/Gebäudegrundriss/)
  }
})

test('continental house edge agrees across fog, shore obstacles and automatic target selection',()=>{
  const game=createGame(2,arenaOptions)
  const worker=game.entities.find(e=>e.id===3)
  Object.assign(worker,{x:-13,z:0,order:{type:'move',x:10,z:0,engage:true}})
  const site={type:'house',id:90000,housing:1,owner:1,x:3,z:0,hp:500,maxHp:500,queue:[],buildLeft:0}
  const enemy={...worker,id:90001,owner:1,x:2}
  game.entities=[worker,site,enemy]
  for(const [x,seen] of [[-13,true],[-13.001,false]]){
    worker.x=x
    const view=playerView(game,0,updateVision(game)[0])
    const contact=view.entities.find(e=>e.id===site.id)
    assert.equal(contact?.housing,seen?1:undefined)
    assert.equal(contact?.queue,undefined)
    assert.ok(!view.entities.some(e=>e.id===enemy.id))
    assert.equal(!!shoreObserver(game,0)(site),seen)
    const choice=chooseContact(game,worker,20,hostile,()=>true)
    assert.equal(choice?.target,seen?site:undefined)
  }
})

test('continental house preview and completed steps share the same foundation',()=>{
  const {settings}=createGame(2,arenaOptions)
  const preview=supports('house',new MeshBasicMaterial(),4,undefined,1)
  const built=supports('house',undefined,4,undefined,1)
  const a=new Group(),b=new Group()
  preview.place(settings,a,arenaOrder)
  built.place(settings,b,arenaOrder)
  assert.equal(a.position.y,b.position.y)
  assert.deepEqual(preview.instanceMatrix.array,built.instanceMatrix.array)
  const matrix=new Matrix4()
  for(let i=0;i<built.count;i++){
    built.getMatrixAt(i,matrix)
    const {x,z}=new Vector3().setFromMatrixScale(matrix)
    const center=new Vector3().setFromMatrixPosition(matrix)
    assert.ok(Math.hypot(Math.abs(center.x)+x/2,Math.abs(center.z)+z/2)<=4)
  }
  assert.ok(built.count>0)
})

for(const large of [true,false])test('continental house preserves '+(large?'large':'legacy')+' foundations across construction and replay',t=>{
  const game=createGame(2,arenaOptions)
  if(!large){
    delete game.housing
    for(const e of game.entities)delete e.housing
  }
  const data=room(game)
  const build={...arenaOrder,kind:'house'}
  order(data,build)
  const site=game.entities.at(-1),view=playerView(game,0,data.fog[0])
  assert.equal(view.housing,large?8:undefined)
  assert.equal(footprint(view.entities.find(e=>e.id===site.id)),large?4:1.65)
  const other={...build,x:site.x+6}
  const preview=checkSite(view.entities,0,'house',other,game.settings,Infinity,game.aviation,game.wonders,view.housing)
  assert.equal(preview.error??null,large?'occupied':null)
  if(large){
    const wood=game.players[0].wood
    assert.equal(command(game,0,other),'occupied')
    assert.equal(game.players[0].wood,wood)
  }
  for(let i=0;i<500&&site.buildLeft;i++)tick(data)
  assert.equal(site.buildLeft,0)
  const loaded=restore(t,data)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
  loaded.game.entities.find(e=>e.id===site.id).housing=large?undefined:1
  assert.throws(()=>checkSave(loaded),/Wohnhaus/)
  if(large){
    delete game.housing
    assert.throws(()=>checkSave(data),/Wohnhausversion/)
  }
})

for(const profile of ['EE','AoC'])test(profile+' continental arena reserves twelve metres through construction, save and replay',t=>{
  const data=room(createGame(2,{...arenaOptions,profile})),{game}=data
  const p=game.players[0],stock=[p.gold,p.stone,p.wood]
  assert.equal(game.wonders,2)
  const overlap={...arenaOrder,x:-661.25}
  assert.equal(checkSite(game.entities,0,'colosseum',overlap,game.settings,Infinity,game.aviation,game.wonders).error,'occupied')
  assert.equal(command(game,0,overlap),'occupied')
  assert.deepEqual([p.gold,p.stone,p.wood],stock)
  order(data,arenaOrder)
  const site=game.entities.at(-1)
  assert.equal(site.arena,2)
  assert.deepEqual([p.gold,p.stone,p.wood],stock.map(v=>v-500))
  assert.equal(command(game,0,{...arenaOrder,kind:'house',x:site.x+10}),'occupied')
  for(let i=0;i<1000&&site.buildLeft;i++)tick(data)
  assert.equal(site.buildLeft,0)
  assert.equal(playerView(game,0,data.fog[0]).populationShift,10)
  const loaded=restore(t,data)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
  delete loaded.game.entities.find(e=>e.id===site.id).arena
  assert.throws(()=>checkSave(loaded),/Wunder/)
})

test('old continental matches retain their compact arena and cannot be silently promoted',t=>{
  const game=createGame(2,arenaOptions)
  game.wonders=1
  const data=room(game)
  order(data,arenaOrder)
  tick(data)
  const site=game.entities.at(-1)
  assert.equal(site.arena,undefined)
  const loaded=restore(t,data)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
  loaded.game.wonders=2
  assert.throws(()=>checkSave(loaded),/Wunderversion/)
  assert.equal(createGame(2,{...arenaOptions,mapSize:7}).wonders,1)
})

test('continental arena sight exposes the building edge but never a hidden nearby unit',()=>{
  const game=createGame(2,arenaOptions)
  const worker=game.entities.find(e=>e.id===3)
  Object.assign(worker,{x:-13,z:0})
  const site={type:'colosseum',id:90000,arena:2,owner:1,x:11,z:0,hp:3500,maxHp:3500,queue:[],buildLeft:0}
  const enemy={...worker,id:90001,owner:1,x:12}
  game.entities=[worker,site,enemy]
  const view=()=>playerView(game,0,updateVision(game)[0])
  const contact=view().entities.find(e=>e.id===site.id)
  assert.equal(contact.arena,2)
  assert.equal(contact.queue,undefined)
  assert.equal(view().entities.some(e=>e.id===enemy.id),false)
  worker.x-=.001
  assert.ok(!view().entities.some(e=>e.id===site.id))
  worker.x=-9
  assert.ok(playerView(game,1,updateVision(game)[1]).entities.some(e=>e.id===worker.id))
})

test('continental arena blocks a march across its centre but can be hit from the rim',()=>{
  const game=createGame(2,arenaOptions)
  const fighter=game.entities.find(e=>e.type==='soldier'&&e.owner===0)
  const worker=game.entities.find(e=>e.id===3)
  const site={type:'colosseum',id:90000,arena:2,owner:1,x:0,z:0,hp:3500,maxHp:3500,queue:[],buildLeft:0}
  game.entities=[worker,fighter,site,...game.entities.filter(e=>e.type==='town')]
  Object.assign(worker,{x:-16,z:0})
  Object.assign(fighter,{x:0,z:-12.61})
  assert.equal(command(game,0,{type:'move',ids:[worker.id],x:16,z:0}),null)
  assert.equal(command(game,0,{type:'attack',ids:[fighter.id],target:site.id}),null)
  for(let i=0;i<600&&worker.x<15.5;i++){
    step(game)
    assert.ok(Math.hypot(worker.x,worker.z)>=12.34)
    assert.ok(Math.hypot(fighter.x,fighter.z)>=12.34)
  }
  assert.ok(worker.x>=15.5)
  assert.ok(site.hp<3500)
})

test('coastal continental arena rejects a wet foundation before payment',()=>{
  const game=createGame(2,{...arenaOptions,terrainKind:1,seed:44})
  const x=Array.from({length:1023},(_,i)=>i+1).find(x=>terrainHeight(game.settings,x,0)>0)+8
  const site={...arenaOrder,x,z:0}
  const before=structuredClone(game.players[0])
  assert.equal(checkSite([],0,'colosseum',site,game.settings,Infinity,game.aviation,1).error,undefined)
  assert.equal(checkSite([],0,'colosseum',site,game.settings,Infinity,game.aviation,2).error,'position')
  assert.equal(command(game,0,site),'position')
  assert.deepEqual(game.players[0],before)
})

test('continental arena preview and completed foundation share an elliptical plinth on a slope',()=>{
  const {settings}=createGame(2,arenaOptions)
  const point={x:arenaOrder.x,z:arenaOrder.z}
  const preview=supports('colosseum',new MeshBasicMaterial(),4,2)
  const built=supports('colosseum',undefined,4,2)
  const a=new Group(),b=new Group()
  preview.place(settings,a,point)
  built.place(settings,b,point)
  assert.equal(a.position.y,b.position.y)
  assert.deepEqual(preview.instanceMatrix.array,built.instanceMatrix.array)
  const matrix=new Matrix4()
  built.getMatrixAt(built.count-1,matrix)
  const {x,z}=new Vector3().setFromMatrixScale(matrix)
  assert.equal(x,12)
  assert.ok(Math.abs(z-9.72)<1e-5)
})


for(const profile of ['EE','AoC'])for(const fishing of [4,5])
test(profile+' motor course past a new diagonal pier, revision '+fishing,t=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  game.fishing=fishing
  const data=room(game)
  const run=(cmd,n)=>{
    order(data,cmd)
    for(let i=0;i<n;i++)tick(data)
  }
  run({type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78},180)
  const ids=[game.entities.at(-1).id]
  for(let i=0;i<3;i++)run({type:'upgrade',kind:'boat',ids},100)
  run({type:'train',kind:'boat',ids},100)
  const boat=game.entities.at(-1)
  const move={type:'move',ids:[boat.id],x:-46.5,z:-9}
  run(move,1)
  assert.deepEqual(boat.order.path,[])
  order(data,{type:'build',kind:'dock',ids:[3],x:-51.5,z:-1.5})
  const site=game.entities.at(-1)
  assert.ok(site.buildLeft>0)
  if(fishing===5){
    for(const [owner,type,detour] of [[0,'navalYard',true],[1,'dock',false],[1,'navalYard',false]]){
      const copy=structuredClone(game)
      Object.assign(copy.entities.at(-1),{owner,type})
      assert.equal(command(copy,0,move),null)
      assert.equal(copy.entities.find(e=>e.id===boat.id).order.path.length>0,detour)
    }
  }
  tick(data)
  assert.equal(boat.order.path.length>0,fishing===5)
  const loaded=restore(t,data)
  for(let i=0;i<150&&boat.order;i++){
    tick(data);tick(loaded)
    if(fishing===5){
      const along=(boat.x-site.x+boat.z-site.z)*Math.SQRT1_2
      const side=Math.abs(boat.x-site.x-boat.z+site.z)*Math.SQRT1_2
      assert.ok(Math.hypot(Math.max(0,side-1.44),Math.max(0,along-2.45,-1.8-along))>=1.66)
    }
  }
  assert.equal(boat.order,null)
  assert.deepEqual([boat.x,boat.z],[move.x,move.z])
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

for(const profile of ['EE','AoC'])for(const transport of [5,6])
test(profile+' loaded transport returns to its own berth with route revision '+transport,t=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  assert.equal(game.transport,6)
  game.transport=transport
  const data=room(game)
  const run=(cmd,n)=>{
    order(data,cmd)
    for(let i=0;i<n;i++)tick(data)
  }
  run({type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78},180)
  const dock=game.entities.at(-1)
  run({type:'train',kind:'transport',ids:[dock.id]},100)
  const ship=game.entities.at(-1),ids=[ship.id]
  const berth={x:ship.x,z:ship.z}
  const exit=landing(game.settings,dock.x,dock.z)
  const board={type:'board',ids:[3],target:ship.id}
  const distance=Math.hypot(ship.x-dock.x,ship.z-dock.z)
  if(transport===6){
    assert.ok(distance>5&&distance<=6)
    const lost=structuredClone(game)
    lost.entities.find(e=>e.id===dock.id).owner=1
    assert.equal(command(lost,0,board),'beach')
    assert.equal(command(game,0,{type:'move',ids,...exit}),'water')
  }else assert.deepEqual(berth,exit)
  run(board,1)
  if(transport===6)assert.equal(command(game,0,{type:'move',ids,x:-33,z:29}),'water')
  run({type:'move',ids,x:-27,z:34},5)
  assert.ok(ship.order&&ship.passengers.length===1)
  if(transport===6){
    const broken=structuredClone(data)
    broken.game.entities.at(-1).order.path.push({x:dock.x,z:dock.z})
    assert.throws(()=>checkSave(broken))
  }
  const loaded=restore(t,data)
  for(let i=0;i<250&&ship.order;i++){tick(data);tick(loaded)}
  assert.equal(ship.order,null)
  assert.deepEqual(loaded.game,game)
  run({type:'move',ids,...berth},250)
  assert.equal(ship.order,null)
  assert.deepEqual([ship.x,ship.z],[berth.x,berth.z])
  const [worker]=ship.passengers
  run({type:'disembark',ids,x:worker.x,z:worker.z},1)
  assert.equal(ship.passengers.length,0)
  assert.ok(game.entities.some(e=>e.id===3))
  assert.deepEqual(replay(data.replay,game.tick),game)
})

for(const profile of ['EE','AoC'])for(const navy of [2,3])
test(profile+' warship launch, coastal course and replay with navy '+navy,t=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  assert.equal(game.navy,3)
  game.navy=navy
  const data=room(game)
  const run=(cmd,n)=>{
    order(data,cmd)
    for(let i=0;i<n;i++)tick(data)
  }
  run({type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78},180)
  const dock=game.entities.at(-1)
  run({type:'train',kind:'warRaft',ids:[dock.id]},150)
  const ship=game.entities.at(-1),ids=[ship.id]
  assert.equal(ship.warRaft,true)
  const exit=landing(game.settings,dock.x,dock.z)
  if(navy===3){
    assert.ok(Math.hypot(ship.x-dock.x,ship.z-dock.z)>5)
    assert.equal(command(game,0,{type:'move',ids,...exit}),'water')
  }else assert.deepEqual({x:ship.x,z:ship.z},exit)
  run({type:'move',ids,x:-27,z:34},5)
  if(navy===3){
    assert.equal(command(game,0,{type:'move',ids,x:-33,z:29}),'water')
    assert.ok(ship.order.path.length>0)
    const broken=structuredClone(data)
    broken.game.entities.at(-1).order.path.push({x:dock.x,z:dock.z})
    assert.throws(()=>checkSave(broken))
  }
  const loaded=restore(t,data)
  for(let i=0;i<500&&ship.order;i++){tick(data);tick(loaded)}
  assert.equal(ship.order,null)
  assert.deepEqual([ship.x,ship.z],[-27,34])
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(data.replay,game.tick),game)
})

for(const submarines of [3,4])test('continental shipyard preserves launch, scale and saved course in revision '+submarines,t=>{
  const game=createGame(2,{...options,mapSize:8,profile:'AoC',startEpoch:14,stock:'deathmatch'})
  assert.equal(game.submarines,4)
  game.submarines=submarines
  if(submarines===4){
    const shallow={type:'build',ids:[3],kind:'navalYard',x:-486.62805392245673,z:-68.89743402345059}
    const wood=game.players[0].wood,count=game.entities.length
    assert.equal(command(game,0,shallow),'hunterBerth')
    assert.equal(game.players[0].wood,wood)
    assert.equal(game.entities.length,count)
  }
  const data=room(game)
  order(data,{type:'build',ids:[3],kind:'navalYard',x:-496.84,z:-1.95})
  const yard=game.entities.at(-1)
  for(let i=0;i<700&&yard.buildLeft;i++)tick(data)
  assert.equal(yard.buildLeft,0)
  order(data,{type:'train',kind:'hunter',ids:[yard.id]})
  for(let i=0;i<161;i++)tick(data)
  const ship=game.entities.at(-1),ids=[ship.id]
  assert.equal(ship.hunter,true)
  assert.equal(ship.ocean,submarines===4?true:undefined)
  const distance=ship.x-yard.x
  if(submarines===4){
    assert.equal(distance,10)
    assert.equal(command(game,0,{type:'move',ids,x:yard.x+5.5,z:yard.z}),'water')
  }else assert.equal(distance,5.5)
  order(data,{type:'move',ids,x:-466.84,z:-1.95})
  tick(data)
  const loaded=restore(t,data)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
  loaded.game.entities.at(-1).ocean=submarines!==4
  assert.throws(()=>checkSave(loaded),/Marinewerft/)
})

for(const profile of ['EE','AoC'])for(const current of [false,true])
test(profile+' house foundations reserve a motor launch turning circle, shoreSites '+Number(current),t=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  assert.equal(game.shoreSites,7)
  if(!current)delete game.shoreSites
  const data=room(game)
  const run=(cmd,n)=>{
    order(data,cmd)
    for(let i=0;i<n;i++)tick(data)
  }
  run({type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78},180)
  const ids=[game.entities.at(-1).id]
  for(let i=0;i<3;i++)run({type:'upgrade',kind:'boat',ids},100)
  run({type:'train',kind:'boat',ids},100)
  const boat=game.entities.at(-1)
  const move={type:'move',ids:[boat.id],x:-47.68,z:-7.1}
  run(move,1)
  assert.deepEqual(boat.order.path,[])
  order(data,{type:'build',kind:'house',ids:[3],x:-50.7,z:-7.9})
  const site=game.entities.at(-1)
  assert.ok(site.buildLeft>0)
  assert.equal(playerView(game,0,data.fog[0]).shoreSites,game.shoreSites)
  for(const [owner,hp] of [[1,500],[0,0],[0,500]]){
    const copy=structuredClone(game)
    Object.assign(copy.entities.at(-1),{owner,hp})
    assert.equal(command(copy,0,move),current&&owner===0&&hp?'water':null)
  }
  const loaded=restore(t,data)
  for(let i=0;i<160&&boat.order;i++){tick(data);tick(loaded)}
  assert.equal(boat.order,null)
  assert.equal(Math.hypot(boat.x-site.x,boat.z-site.z)>=1.65+1.66,current)
  if(!current)assert.deepEqual([boat.x,boat.z],[move.x,move.z])
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

for(const profile of ['EE','AoC'])for(const fishing of [1,6])
test(profile+' pre-industrial fishing route survives save and replay, revision '+fishing,t=>{
  const game=createGame(2,{...options,profile,startEpoch:4,endEpoch:7})
  assert.equal(game.fishing,7)
  game.fishing=fishing
  const data=room(game)
  order(data,{type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78})
  const dock=game.entities.at(-1)
  for(let i=0;i<200&&dock.buildLeft;i++)tick(data)
  order(data,{type:'train',kind:'boat',ids:[dock.id]})
  for(let i=0;i<200&&game.entities.at(-1).type!=='boat';i++)tick(data)
  const boat=game.entities.at(-1)
  assert.equal(boat.type,'boat')
  assert.ok(Math.abs(boat.x-(fishing===6?-47.49:-49.15))<1e-8)
  const move={type:'move',ids:[boat.id],x:-32.875,z:-37}
  order(data,move)
  assert.equal(!!boat.order.path?.length,fishing===6)
  tick(data)
  const loaded=restore(t,data)
  for(let i=0;i<500&&boat.order;i++){tick(data);tick(loaded)}
  assert.deepEqual([boat.x,boat.z],[move.x,move.z])
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

for(const profile of ['EE','AoC'])for(const revision of [1,2])
test(profile+' mixed fleet clears a dock before the next launch, shoreSites '+revision,t=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  game.shoreSites=revision
  const data=room(game)
  const until=done=>{
    for(let i=0;i<300&&!done();i++)tick(data)
    assert.ok(done(),String(done))
  }
  order(data,{type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78})
  const dock=game.entities.at(-1),ids=[dock.id]
  until(()=>!dock.buildLeft)
  order(data,{type:'train',kind:'boat',ids})
  until(()=>!dock.queue.length)
  const first=game.entities.at(-1)
  assert.equal(first.type,'boat')
  order(data,{type:'move',ids:[first.id],x:-45.65,z:4.78})
  until(()=>!first.order)
  order(data,{type:'train',kind:'transport',ids})
  const wood=game.players[0].wood,next=game.nextId
  until(()=>dock.queue[0]?.left===1)
  for(let i=0;i<10;i++)tick(data)
  assert.equal(dock.queue.length,revision===2?1:0)
  assert.equal(game.nextId,revision===2?next:next+1)
  if(revision===2)assert.equal(dock.queue[0].left,1)
  const loaded=restore(t,data)
  const move={type:'move',ids:[first.id],x:-39.25,z:4.78}
  order(data,move)
  order(loaded,move)
  for(let i=0;i<80;i++){
    tick(data);tick(loaded)
    if(revision===2&&dock.queue.length===0)assert.ok(Math.hypot(first.x+47.15,first.z-4.78)>=4.51-1e-8)
  }
  assert.equal(dock.queue.length,0)
  assert.equal(game.nextId,next+1)
  assert.equal(game.players[0].wood,wood)
  assert.equal(game.entities.at(-1).transport,true)
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

for(const profile of ['EE','AoC'])for(const revision of [2,3])
test(profile+' manual passage saves and replays around a stationary boat, shoreSites '+revision,t=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  game.shoreSites=revision
  const data=room(game)
  const until=done=>{
    for(let i=0;i<300&&!done();i++)tick(data)
    assert.ok(done(),String(done))
  }
  order(data,{type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78})
  const dock=game.entities.at(-1)
  until(()=>!dock.buildLeft)
  function launch(){
    order(data,{type:'train',kind:'boat',ids:[dock.id]})
    until(()=>!dock.queue.length)
    return game.entities.at(-1)
  }
  const first=launch()
  order(data,{type:'move',ids:[first.id],x:-33,z:4.78})
  until(()=>!first.order)
  const second=launch()
  order(data,{type:'move',ids:[second.id],x:-18,z:4.78})
  if(revision===3)until(()=>second.order?.path?.length)
  const loaded=restore(t,data)
  let gap=Infinity
  for(let i=0;i<300&&second.order;i++){
    tick(data);tick(loaded)
    gap=Math.min(gap,Math.hypot(first.x-second.x,first.z-second.z))
  }
  assert.ok(revision===3?gap>=3.32:gap<1,String(gap))
  assert.deepEqual([second.x,second.z],[-18,4.78])
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

for(const mode of ['swap','cross','busy','foreign','legacy'])
test('ships on manual routes, '+mode,()=>{
  const game=createGame(2,{...options,startEpoch:13,stock:'deathmatch'})
  if(mode==='legacy')game.shoreSites=6
  function add(owner,x,z){
    const boat={type:'boat',owner,id:game.nextId++,x,z,level:0,hp:100,maxHp:100,load:0,order:null}
    game.entities.push(boat)
    return boat
  }
  const a=add(0,-42,4.78),b=add(Number(mode==='foreign'||mode==='legacy'),mode==='swap'?-18:-33,mode==='cross'?-4.22:4.78)
  const move=(boat,x,z=4.78)=>assert.equal(command(game,0,{type:'move',ids:[boat.id],x,z}),null)
  const target=mode==='busy'?-33:-18
  move(a,target)
  if(mode==='swap')move(b,-42)
  if(mode==='cross')move(b,-33,14)
  for(let i=0;i<240;i++){
    if(i===90&&mode==='busy'){
      assert.equal(a.order.type,'move')
      move(b,-18)
    }
    step(game)
    if(mode==='legacy')assert.equal(a.z,4.78)
    else assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=3.32-1e-8)
  }
  assert.deepEqual([a.x,a.z,a.order],[target,4.78,null])
  assert.equal(b.order,null)
  if(mode==='swap')assert.equal(b.x,-42)
  if(mode==='cross')assert.equal(b.z,14)
})

for(const profile of ['EE','AoC'])
test(profile+' ferry group waits outside a shared destination and gives way on departure',()=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  const ferries=[-42,-33].map(x=>{
    const e={type:'boat',owner:0,id:game.nextId++,transport:true,passengers:[],
      x,z:4.78,level:0,hp:100,maxHp:100,load:0,order:null}
    game.entities.push(e)
    return e
  })
  const [waiting,first]=ferries
  const move=(boats,x)=>assert.equal(command(game,0,{type:'move',ids:boats.map(e=>e.id),x,z:4.78}),null)
  const sailFor=ticks=>{
    for(let i=0;i<ticks;i++){
      step(game)
      assert.ok(Math.hypot(first.x-waiting.x,first.z-waiting.z)>=5.7-1e-8)
    }
  }
  move(ferries,-18)
  sailFor(140)
  assert.equal(first.x,-18)
  assert.equal(waiting.order.x,-18)
  move([first],-42)
  sailFor(250)
  assert.deepEqual(ferries.map(e=>[e.x,e.z,e.order]),[[-18,4.78,null],[-42,4.78,null]])
})

for(const profile of ['EE','AoC'])for(const fishing of [6,7])
test(profile+' fishing fleet shares one school and dock through save and replay, revision '+fishing,t=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  game.fishing=fishing
  const data=room(game)
  const until=done=>{
    for(let i=0;i<400&&!done();i++)tick(data)
    assert.ok(done(),String(done))
  }
  order(data,{type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78})
  const dock=game.entities.at(-1),school=game.entities.find(e=>e.type==='fish')
  until(()=>!dock.buildLeft)
  function launch(){
    order(data,{type:'train',kind:'boat',ids:[dock.id]})
    until(()=>!dock.queue.length)
    return game.entities.at(-1)
  }
  const a=launch()
  order(data,{type:'move',ids:[a.id],x:-35,z:5})
  until(()=>!a.order)
  const b=launch(),food=game.players[0].food,stock=school.hp
  order(data,{type:'gather',ids:[a.id,b.id],target:school.id})
  let gap=Infinity,loaded
  const deliveries=[0,0]
  for(let i=0;i<2100&&(a.order||b.order);i++){
    const loads=[a.load,b.load]
    tick(data)
    if(loaded)tick(loaded)
    else if(fishing===7?[a,b].some(e=>e.order?.path?.length):a.load&&b.load)loaded=restore(t,data)
    for(const [j,e] of [a,b].entries())if(loads[j]&&!e.load)deliveries[j]++
    gap=Math.min(gap,Math.hypot(a.x-b.x,a.z-b.z))
    assert.equal(game.players[0].food-food+school.hp+a.load+b.load,stock)
  }
  assert.ok(fishing===7?gap>=3.32:gap===0,String(gap))
  assert.ok(deliveries.every(n=>n>0))
  assert.equal(game.players[0].food-food,stock)
  assert.deepEqual([a.order,b.order],[null,null])
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

for(const profile of ['EE','AoC'])
test(profile+' loaded boats use separate berths and retain cargo when both are blocked',()=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  const issue=cmd=>assert.equal(command(game,0,cmd),null)
  issue({type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78})
  const dock=game.entities.at(-1)
  for(let i=0;i<300&&dock.buildLeft;i++)step(game)
  const boats=[-39,-34,-29].map(x=>({type:'boat',id:game.nextId++,owner:0,x,z:5,
    level:0,load:10,hp:100,maxHp:100,order:null}))
  game.entities.push(...boats)
  const food=game.players[0].food
  issue({type:'unload',ids:boats.map(e=>e.id),target:dock.id})
  const run=()=>{
    for(let i=0;i<180;i++){
      step(game)
      for(const [j,a] of boats.entries())for(const b of boats.slice(j+1))
        assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=3.32-1e-8)
      assert.equal(game.players[0].food-food+boats.reduce((n,b)=>n+b.load,0),30)
    }
  }
  run()
  assert.equal(game.players[0].food-food,20)
  assert.equal(boats[2].order.type,'unload')
  issue({type:'move',ids:[boats[0].id],x:-21,z:9})
  run()
  assert.equal(game.players[0].food-food,30)
  assert.ok(boats.every(e=>!e.order))
})

for(const profile of ['EE','AoC'])for(const action of ['attack','land','wait'])
for(const revision of action==='wait'?[5,7]:[4,5,7])
test(profile+' naval '+action+' beside a moored boat, shoreSites '+revision,t=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  game.shoreSites=revision
  const data=room(game)
  const send=(owner,cmd)=>{
    assert.ok(canTarget(game,data.fog[owner],cmd,owner))
    assert.equal(command(game,owner,cmd),null)
    recordOrder(data,owner,data.replay.orders.length+1,cmd)
    return game.entities.at(-1)
  }
  const until=done=>{
    for(let i=0;i<800&&!done();i++)tick(data)
    assert.ok(done(),String(done))
  }
  const dock=send(0,{type:'build',kind:'dock',ids:[3],x:-52.65,z:4.78})
  const other=action==='attack'?send(1,{type:'build',kind:'dock',ids:[27],x:40,z:4.78}):null
  until(()=>!dock.buildLeft&&!other?.buildLeft)
  send(0,{type:'train',kind:'boat',ids:[dock.id]})
  if(other)send(1,{type:'train',kind:'boat',ids:[other.id]})
  until(()=>!dock.queue.length&&!other?.queue.length)
  const blocker=game.entities.find(e=>e.type==='boat'&&e.owner===0)
  const target=game.entities.find(e=>e.type==='boat'&&e.owner===1)
  // Occupy the original firing point, the preferred beach or the only inlet.
  const [x,z]={
    attack:[revision>=7?-21.5:-20.99898927535761,4.702171558597986],
    land:[-37.65286404500042,24.76393202250021],
    wait:[-26.4820664196619,35.7770664196619]
  }[action]
  send(0,{type:'move',ids:[blocker.id],x,z})
  if(target)send(1,{type:'move',ids:[target.id],x:-18,z:4.78})
  until(()=>!blocker.order&&!target?.order)
  send(0,{type:'train',kind:target?'warRaft':'transport',ids:[dock.id]})
  until(()=>!dock.queue.length)
  const ship=game.entities.at(-1),ids=[ship.id]
  if(!target)send(0,{type:'board',ids:[3],target:ship.id})
  const beach=action==='wait'?{x:-30.724,z:40.019}:{x:-42.125,z:27}
  send(0,target?{type:'attack',ids,target:target.id}:{type:'land',ids,...beach})
  tick(data)
  if(action==='wait'){
    assert.equal(ship.passengers.length,1)
    assert.ok(ship.order.retryAt>game.tick)
    const bad=structuredClone(data)
    bad.game.entities.find(e=>e.id===ship.id).order.retryAt+=100
    assert.throws(()=>checkSave(bad))
  }
  const loaded=restore(t,data)
  let gap=Infinity
  for(let i=0;i<500&&ship.order&&!ship.shot;i++){
    if(i===15&&action==='wait'){
      assert.equal(ship.passengers.length,1)
      const move={type:'move',ids:[blocker.id],x:-18,z:4.78}
      order(data,move)
      order(loaded,move)
    }
    tick(data);tick(loaded)
    gap=Math.min(gap,Math.hypot(ship.x-blocker.x,ship.z-blocker.z))
  }
  assert.ok(revision>=5?gap>=4.51-1e-8:gap<1e-6,String(gap))
  if(target){
    assert.equal(ship.shot?.target,target.id)
    assert.ok(target.hp<target.maxHp)
  }else{
    assert.equal(ship.passengers.length,0)
    const citizen=game.entities.find(e=>e.id===3)
    assert.deepEqual([citizen.x,citizen.z],[beach.x,beach.z])
  }
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

for(const profile of ['EE','AoC'])for(const revision of [5,6])
test(profile+' foreign pier changes routes only after sight, shoreSites '+revision,t=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  game.shoreSites=revision
  const data=room(game)
  order(data,{type:'build',ids:[3],kind:'dock',x:-52.65,z:4.78})
  const enemy={type:'build',ids:[27],kind:'dock',x:40,z:4.78}
  assert.equal(command(game,1,enemy),null)
  recordOrder(data,1,2,enemy)
  const [dock,other]=game.entities.filter(e=>e.type==='dock')
  for(let i=0;i<270;i++)tick(data)
  assert.equal(other.buildLeft,0)
  order(data,{type:'train',kind:'boat',ids:[dock.id]})
  for(let i=0;i<120;i++)tick(data)
  const boat=game.entities.find(e=>e.type==='boat')
  const move=(x,z)=>({type:'move',ids:[boat.id],x,z})
  function route(state,cmd){
    const ship=structuredClone(state.entities.find(e=>e.id===boat.id))
    const error=marineCommand([ship],cmd,null,state.settings,state)
    return {error,path:ship.order?.path}
  }
  const view=()=>playerView(game,0,data.fog[0])
  const empty={...game,entities:game.entities.filter(e=>e!==other)}
  const blocked=move(38,1)
  assert.ok(!view().entities.some(e=>e.id===other.id))
  assert.equal(route(empty,blocked).error,null)
  assert.deepEqual(route(game,blocked),route(empty,blocked))
  assert.deepEqual(route(view(),blocked),route(empty,blocked))
  const hidden=structuredClone(game)
  order(data,move(36,-5))
  for(let i=0;i<400&&boat.order;i++)tick(data)
  assert.equal(boat.x,36)
  assert.ok(view().entities.some(e=>e.id===other.id&&!e.remembered))
  const remembered=playerView(hidden,0,updateVision(hidden,data.fog)[0])
  assert.ok(remembered.entities.some(e=>e.id===other.id&&e.remembered))
  assert.deepEqual(route(remembered,blocked),route(hidden,blocked))
  assert.equal(route(game,blocked).error,revision===6?'water':null)
  assert.deepEqual(route(view(),blocked),route(game,blocked))
  const cross=move(37,10)
  const predicted=route(view(),cross)
  order(data,cross)
  assert.deepEqual(boat.order.path,predicted.path)
  assert.equal(boat.order.path.length>0,revision===6)
  tick(data)
  const loaded=restore(t,data)
  let gap=Infinity
  for(let i=0;i<120&&boat.order;i++){
    tick(data)
    tick(loaded)
    gap=Math.min(gap,Math.hypot(boat.x-other.x,boat.z-other.z))
  }
  assert.deepEqual([boat.x,boat.z],[37,10])
  assert.ok(revision===6?gap>4.79:gap<3.35,String(gap))
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

test('continental shore obstacles match exact contacts without replacing another seat’s sight',()=>{
  const game=createGame(2,{...options,mapSize:8,startEpoch:13})
  const worker=game.entities.find(e=>e.id===3)
  const enemy={id:90000,type:'house',owner:1,x:14,z:1,hp:500,maxHp:500,queue:[]}
  game.entities=[worker,enemy]
  assert.equal(game.contactVision,1)
  for(const [x,expected] of [[1,false],[2,true],[1.999,false],[2.001,true]]){
    Object.assign(worker,{x,z:1})
    const fog=updateVision(game)
    const snapshot=playerView(game,0,fog[0])
    assert.equal(snapshot.entities.some(e=>e.id===enemy.id),expected)
    for(const state of [game,snapshot]){
      supplyPiers(state,0)
      assert.equal(!!kernel.motor_leg_clear(14,1,14,1),!expected)
    }
    supplyPiers(game,1)
    assert.deepEqual(playerView(game,0,fog[0]),snapshot)
  }
  enemy.planned=true
  supplyPiers(game,0)
  assert.ok(kernel.motor_leg_clear(14,1,14,1))
  delete enemy.planned
  Object.assign(enemy,{type:'colosseum',arena:2,x:24})
  supplyPiers(game,0)
  assert.ok(!kernel.motor_leg_clear(24,1,24,1))
})

for(const profile of ['EE','AoC'])for(const revision of [6,7])
test(profile+' opposite fleets cross and replay, shoreSites '+revision,t=>{
  const game=createGame(2,{...options,profile,startEpoch:13,stock:'deathmatch'})
  game.shoreSites=revision
  const data=room(game)
  function send(i,cmd){
    assert.equal(command(game,i,cmd),null)
    recordOrder(data,i,data.replay.orders.length+1,cmd)
  }
  for(const i of [0,1])send(i,{type:'build',ids:[i?27:3],kind:'dock',x:i?40:-52.65,z:4.78})
  for(let n=0;n<270;n++)tick(data)
  const own=(i,type)=>game.entities.find(e=>e.owner===i&&e.type===type)
  for(const i of [0,1])send(i,{type:'train',kind:'boat',ids:[own(i,'dock').id]})
  for(let n=0;n<120;n++)tick(data)
  const a=own(0,'boat'),b=own(1,'boat')
  for(const i of [0,1])send(i,{type:'move',ids:[i?b.id:a.id],x:i?-46.4:26,z:4.78})
  let gap=Infinity,loaded
  for(let i=0;i<450&&(a.order||b.order);i++){
    tick(data)
    if(loaded)tick(loaded)
    gap=Math.min(gap,Math.hypot(a.x-b.x,a.z-b.z))
    if(!loaded&&gap<10)loaded=restore(t,data)
  }
  assert.ok(revision===7?gap>=3.32-1e-8:Math.abs(gap-1.802193)<1e-6,String(gap))
  assert.deepEqual([a.x,b.x],[26,-46.4])
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

test('ships divert for allied and detected submarines only',()=>{
  function voyage(mode){
    const game=createGame(2,{...options,startEpoch:13,stock:'deathmatch'})
    if(mode==='ally')Object.assign(game,{diplomacy:1,stances:[3,3]})
    const boat={type:'boat',owner:0,id:game.nextId++,x:-42,z:4.78,level:0,hp:100,maxHp:100,load:0,order:null}
    const sub={type:'boat',owner:1,id:game.nextId++,x:-33,z:4.78,hunter:true,hunterLevel:0,hp:100,maxHp:100}
    game.entities.push(boat)
    if(mode!=='empty')game.entities.push(sub)
    if(mode==='detected')game.entities.push({type:'tower',owner:0,id:game.nextId++,x:-33,z:10,hp:500,maxHp:500,queue:[]})
    const seen=playerView(game,0,updateVision(game)[0]).entities.some(e=>e.id===sub.id)
    assert.equal(seen,mode==='detected'||mode==='ally')
    assert.equal(command(game,0,{type:'move',ids:[boat.id],x:-18,z:4.78}),null)
    const trace=[]
    for(let i=0;i<180&&boat.order;i++){
      step(game)
      trace.push([boat.x,boat.z,structuredClone(boat.order)])
      if(seen)assert.ok(Math.hypot(boat.x-sub.x,boat.z-sub.z)>=3.66-1e-8)
    }
    assert.equal(boat.x,-18)
    return trace
  }
  const empty=voyage('empty')
  assert.deepEqual(voyage('hidden'),empty)
  assert.notDeepEqual(voyage('ally'),empty)
  assert.notDeepEqual(voyage('detected'),empty)
})

for(const revision of [3,4,5,6])test('grain delivery survives a save on the return trip, housing '+revision,t=>{
  const game=createGame(2,arenaOptions)
  game.housing=revision
  if(revision<5)for(const e of game.entities)if(e.type==='town')delete e.housing
  const data=room(game)
  order(data,{...arenaOrder,kind:'granary'})
  const store=game.entities.at(-1),large=revision>=4
  assert.equal(footprint(store),large?6:1.65)
  for(let i=0;i<500&&store.buildLeft;i++)tick(data)
  assert.equal(store.buildLeft,0)
  const field={...arenaOrder,kind:'farm',x:store.x-(revision>=6?7.5:large?9.5:5.15),z:store.z-(revision>=6?10:0)}
  order(data,field)
  const farm=game.entities.at(-1)
  assert.equal(farm.granary,store.id)
  assert.equal(footprint(farm),revision>=6?4:1.65)
  for(let i=0;i<500&&farm.buildLeft;i++)tick(data)
  assert.equal(farm.buildLeft,0)
  order(data,{type:'gather',target:farm.id,ids:[3]})
  const worker=game.entities.find(e=>e.id===3)
  for(let i=0;i<500&&!worker.order?.returning;i++)tick(data)
  assert.ok(worker.order?.returning&&worker.load>0)
  const loaded=restore(t,data),food=game.players[0].food
  for(let i=0;i<300&&worker.load;i++){tick(data);tick(loaded)}
  assert.ok(game.players[0].food>food)
  assert.ok(Math.hypot(worker.x-store.x,worker.z-store.z)<=footprint(store)+.4+1e-9)
  if(revision>=6){
    const altered=structuredClone(loaded)
    const plot=altered.game.entities.find(e=>e.id===farm.id)
    plot.granary=game.entities[0].id
    assert.throws(()=>checkSave(altered),/Feldspeicher/)
    plot.granary=store.id
    plot.x=store.x+14
    assert.throws(()=>checkSave(altered),/Feldspeicher/)
    plot.x=farm.x
    delete plot.housing
    assert.throws(()=>checkSave(altered),/Gebäudegrundriss/)
  }
  assert.deepEqual(loaded.game,game)
  assert.deepEqual(replay(loaded.replay,game.tick),game)
})

for(const revision of [5,6])test('continental granary serves eight fields in revision '+revision,()=>{
  const game=createGame(2,arenaOptions)
  game.housing=revision
  const wide=revision>=6,limit=wide?13.5:10.35,r=wide?12.5:9
  const store={type:'granary',id:10,housing:2,owner:0,x:0,z:0,hp:100}
  const entities=[store]
  const at=(x,z)=>checkSite(entities,0,'farm',{x,z},game.settings,Infinity,game.aviation,game.wonders,game.housing)
  assert.equal(at(limit+.001,0).error,'granary')
  assert.equal(at(limit,0).granary,store)
  assert.equal(at(wide?10.249:7.85,0).error,'occupied')
  for(let i=0;i<8;i++){
    const x=r*Math.cos(i*Math.PI/4),z=r*Math.sin(i*Math.PI/4)
    assert.equal(at(x,z).granary,store)
    entities.push({type:'farm',owner:0,granary:store.id,x,z,hp:1,housing:wide?1:undefined})
  }
  assert.equal(at(-10,0).error,'granary')
})

test('continental town evolves twice without moving its foundation, recruits and replays',t=>{
  const game=createGame(2,arenaOptions),data=room(game)
  const base=game.entities[0]
  assert.equal(base.housing,2)
  order(data,{...arenaOrder,kind:'settlement'})
  const site=game.entities.at(-1),{id,x,z}=site
  for(let i=0;i<500&&site.buildLeft;i++)tick(data)
  assert.equal(site.buildLeft,0)
  for(let staff=1;staff<=15;staff++){
    const worker=()=>game.entities.find(e=>e.owner===0&&e.type==='villager'&&e.hp)
    if(!worker()){
      order(data,{type:'train',kind:'villager',ids:[base.id]})
      for(let i=0;i<250&&!worker();i++)tick(data)
      assert.ok(Math.hypot(worker().x-base.x,worker().z-base.z)>=6.35)
    }
    order(data,{type:'populate',target:id,ids:[worker().id]})
    for(let i=0;i<400&&site.staff!==staff;i++)tick(data)
    assert.equal(site.staff,staff)
    assert.equal(site.type,staff<5?'settlement':staff<15?'town':'capital')
    assert.deepEqual([site.id,site.x,site.z,site.housing,footprint(site)],[id,x,z,2,6])
    if(staff===5||staff===15){
      const loaded=restore(t,data)
      assert.deepEqual(replay(loaded.replay,game.tick),game)
    }
  }
})

test('plateau revision 5 is continental only and switching to a legacy map restores its slope',()=>{
  const game=createGame(2,arenaOptions),s=game.settings
  assert.equal(s.terrainVersion,7)
  assert.equal(createGame(2,{...arenaOptions,mapSize:7}).settings.terrainVersion,4)
  assert.throws(()=>createGame(2,{...arenaOptions,mapSize:7,terrainVersion:5}),RangeError)
  worldSize(s)
  const x=kernel.terrain_start(0,0),z=kernel.terrain_start(0,1)
  const old={...s,terrainVersion:4}
  const slope=terrainHeight(old,x+25,z)
  assert.equal(terrainHeight(s,x+25,z),terrainHeight(s,x,z))
  assert.notEqual(slope,terrainHeight(s,x+25,z))
  assert.equal(terrainHeight(old,x+25,z),slope)
})

test('new valleys reduce mineral scatter, retain starter supplies and preserve revision 5',t=>{
  const settings={...options,terrainKind:0,mapSize:8}
  const prior=createGame(2,{...settings,terrainVersion:5})
  const loaded=restore(t,room(prior))
  assert.deepEqual(replay(loaded.replay,prior.tick),prior)
  const current=createGame(2,settings)
  const ores=g=>g.entities.filter(e=>['stone','iron','gold'].includes(e.type))
  assert.ok(ores(current).length<ores(prior).length/4)
  assert.deepEqual(current.entities.slice(0,48),prior.entities.slice(0,48))
  assert.deepEqual(prior.entities,createGame(2,prior.settings).entities)
  const heights=Array.from({length:601},(_,i)=>terrainHeight(current.settings,i,105))
  assert.ok(heights.some(y=>y<0))
  assert.ok(heights.some(y=>y>20))
  assert.ok(heights.every((_,i)=>terrainHeight(prior.settings,i,105)>0))
  assert.ok(heights.every((_,i)=>terrainHeight(current.settings,i,0)>0))
})
