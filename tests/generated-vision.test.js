import test from 'node:test'
import assert from 'node:assert/strict'
import {broadcastViews,canTarget,playerView,seesContact,updateVision,visionAt} from '../src/visibility.js'
import {siteFor} from '../src/bot-sites.js'
import {botCommands} from '../src/bot.js'
import {createGame,command,step} from '../src/sim.js'
import {landPoint,landSegment} from '../web/terrain-rules.js'

const settings=(mapSize,terrainKind=3)=>({mapType:'generated',mapSize,terrainKind,mapPlayers:2,seed:42})
const unit=(id,owner,x,z,type='soldier')=>({type,id,owner,x,z,hp:100})
const widths=[128,160,208,272,352,448,768,1024,2048]

test('fog keeps 100 × 100 samples and projects sight radii in metres on every generated size',()=>{
  for(const [size,width] of widths.entries()){
    const step=width/100
    const scout=unit(1,0,38.5*step,-42.5*step)
    const game={settings:settings(size),players:[{},{}],entities:[scout]}
    const [fog]=updateVision(game)
    assert.equal(fog.vision.length,10000)
    for(let i=0;i<10000;i++){
      const x=i%100,z=Math.floor(i/100)
      const point={x:(x-49.5)*step,z:(z-49.5)*step}
      const visible=((x-88)**2+(z-7)**2)*width**2<=1200**2
      assert.equal(fog.vision[i]==='2',visible)
      assert.equal(seesContact(scout,point,0,game.settings),visible)
    }
  }
})

test('distant contacts in the same outer quadrant stay hidden after reload and cannot be targeted',()=>{
  const scout=unit(1,0,150,150),near=unit(2,1,158,150),far=unit(3,1,190,150)
  const mine=unit(4,-1,155,150,'gold')
  const game={settings:settings(5),players:[{},{}],entities:[scout,near,far,mine]}
  const target={type:'attack',target:near.id}
  scout.order=target
  let fog=updateVision(game)
  assert.ok(canTarget(game,fog[0],target))
  assert.equal(canTarget(game,fog[0],{type:'attack',target:far.id}),false)
  assert.deepEqual(playerView(game,0,fog[0]).entities.map(e=>e.id),[1,2,4])
  scout.x=90
  mine.hp=10
  fog=updateVision(game,JSON.parse(JSON.stringify(fog)))
  assert.equal(scout.order,null)
  assert.equal(canTarget(game,fog[0],{type:'gather',target:mine.id}),false)
  const view=playerView(game,0,fog[0])
  assert.equal(visionAt(view,mine.x,mine.z),'1')
  assert.deepEqual(view.entities.map(e=>[e.id,e.hp,!!e.remembered]),[[1,100,false],[4,100,true]])
})

test('continental barracks search moves on after an unseen deposit blocks a site',()=>{
  const game=createGame(2,settings(8,0))
  // Random deposits now start outside the plateau. Put a mine just
  // beyond sight but inside the first candidate's exclusion radius.
  const base=game.entities[0]
  const mine=game.entities.find(e=>e.type==='iron'&&Math.abs(e.x-base.x)>150)
  mine.x=base.x-5.5
  mine.z=base.z-16.5
  const view=playerView(game,0,updateVision(game)[0])
  assert.ok(!view.entities.some(e=>e.id===mine.id))
  const town=view.entities.find(e=>e.type==='town')
  const attempt=tick=>{
    const point=siteFor(town,{...view,tick})
    assert.ok(point)
    return command(game,0,{type:'build',kind:'barracks',ids:[3],...point})
  }
  assert.equal(attempt(0),'occupied')
  assert.equal(attempt(120),null)
  assert.equal(game.entities.at(-1).housing,2)
})

test('computer builds and explores on dry ground beyond the old river boundary',()=>{
  for(const size of [5,6,7,8])for(const kind of [1,3,6]){
    const game=createGame(2,settings(size,kind))
    game.tick=600
    const [fog]=updateVision(game)
    const view=playerView(game,0,fog)
    const commands=botCommands(view,0)
    const build=commands.find(c=>c.kind==='barracks')
    assert.ok(build)
    assert.ok(Math.max(Math.abs(build.x),Math.abs(build.z))>50)
    assert.equal(visionAt(view,build.x,build.z),'2')
    assert.equal(command(game,0,build),null)
    const move=commands.find(c=>c.type==='move')
    assert.ok(move)
    assert.ok(landPoint(game.settings,move.x,move.z,.35))
    assert.ok(landSegment(game.settings,view.entities.find(e=>e.id===move.ids[0]),move))
    assert.equal(visionAt(view,move.x,move.z),'0')
    assert.equal(command(game,0,move),null)
  }
})

test('computer locates visible farms and a mining depot in the outer part of a large map',()=>{
  const game=createGame(2,settings(5))
  for(const e of game.entities)if(e.type==='berries')e.hp=1
  let fog=updateVision(game)
  const sites=new Set()
  while(game.tick<600){
    if(game.tick%10===0){
      const view=playerView(game,0,fog[0])
      for(const cmd of botCommands(view,0)){
        if(cmd.type==='build'&&cmd.kind){
          assert.ok(Math.max(Math.abs(cmd.x),Math.abs(cmd.z))>50)
          assert.equal(visionAt(view,cmd.x,cmd.z),'2')
          sites.add(cmd.kind)
        }
        assert.ok(canTarget(game,fog[0],cmd))
        assert.equal(command(game,0,cmd),null)
      }
    }
    step(game)
    fog=updateVision(game,fog)
  }
  for(const kind of ['granary','farm','barracks','settlement'])assert.ok(sites.has(kind),kind)
})

test('large maps split near and hidden targets in the same cell across seat and room changes',()=>{
  for(const size of [6,7]){
    const scout=unit(1,0,-.01,-.01),close=unit(2,1,.01,.01)
    const atEdge=unit(3,1,11.99,-.01),outside=unit(4,1,11.99001,-.01)
    const ore=unit(5,-1,11.99,-.01,'gold')
    const game={settings:settings(size),contactVision:1,players:[{},{},{}],entities:[scout,close,atEdge,outside,ore]}
    const fog=updateVision(game),views=broadcastViews(game)
    const ids=i=>views(i,fog[i]).entities.map(e=>e.id)
    assert.deepEqual(ids(0),[1,2,3,5])
    assert.deepEqual(ids(2),[])
    assert.deepEqual(ids(1),[1,2,3,4,5])
    assert.deepEqual(ids(0),[1,2,3,5])
    assert.deepEqual(Object.keys(fog[0]),['vision','known'])
    const attack=id=>({type:'attack',target:id})
    for(const entity of [close,atEdge,outside]){
      const seen=entity!==outside
      assert.equal(seesContact(scout,entity,0,game.settings,undefined,1),seen)
      assert.equal(canTarget(game,fog[0],attack(entity.id),0),seen)
    }
    const restored=structuredClone({game,fog})
    assert.equal(canTarget(restored.game,restored.fog[0],attack(outside.id),0),false)
    assert.deepEqual(playerView(restored.game,0,restored.fog[0]),views(0,fog[0]))
    scout.order=attack(3)
    scout.x-=.001
    ore.hp=1
    const next=updateVision(game,fog)
    assert.equal(scout.order,null)
    const remembered=playerView(game,0,next[0]).entities.find(e=>e.id===5)
    assert.equal(remembered.remembered,true)
    assert.equal(remembered.hp,100)
    assert.equal(canTarget(game,next[0],{type:'gather',target:5},0),false)
    assert.deepEqual(views(2,next[2]).entities,[])
  }
})

test('shared exact sight expires on loss of a scout and does not publish shots or private orders',()=>{
  const attacker=unit(1,0,50,45),ally=unit(2,1,-.01,-.01),enemy=unit(3,2,.01,.01)
  const planned={...unit(4,2,.02,.01,'house'),planned:true}
  const game={settings:settings(7),contactVision:1,players:[{},{},{}],teams:[0,0,2],
    tick:7,entities:[attacker,ally,enemy,planned]}
  const cmd={type:'attack',target:3}
  attacker.order=cmd
  enemy.order={type:'move',x:10,z:30}
  const before=updateVision(game)
  const first=playerView(game,0,before[0])
  assert.equal(first.contactVision,1)
  assert.ok(canTarget(game,before[0],cmd,0))
  assert.equal(first.entities.find(e=>e.id===3).order,undefined)
  assert.ok(!first.entities.some(e=>e.id===4))
  ally.hp=0
  attacker.shot={tick:7,target:3}
  const after=updateVision(game,before)
  const last=playerView(game,0,after[0],true)
  assert.equal(attacker.order,null)
  assert.equal(last.entities[0].shot,undefined)
  assert.ok(!canTarget(game,after[0],cmd,0))
  assert.ok(!last.entities.some(e=>e.id===3))
})

test('interleaved continental broadcasts retain only the selected seat’s live contacts',()=>{
  function room(x,count){
    const game={settings:settings(8),contactVision:1,players:[{},{},{},{}],
      roles:['human','human','observer','closed'],entities:[
        unit(1,0,x,0),
        {...unit(2,1,x+18,0,'stable'),housing:2},
        {...unit(3,1,x+18.001,0,'siege'),housing:2},
        {...unit(4,1,x+24,0,'colosseum'),arena:2},
        {...unit(5,1,x+3,0,'house'),planned:true,housing:1},
        {...unit(6,0,x+6,0,'house'),planned:true,housing:1},
        ...Array.from({length:count},(_,i)=>unit(i+7,-1,x+(i%21),i%13,'tree'))
      ]}
    const fog=updateVision(game),views=broadcastViews(game)
    return seat=>{
      const expected=playerView(game,seat,fog[seat])
      const state=views(seat,fog[seat])
      assert.deepEqual(state,expected)
      if(!seat)assert.deepEqual(state.entities.filter(e=>e.id<=6).map(e=>e.id),[1,2,4,6])
    }
  }
  const left=room(-560,12),right=room(610,4096)
  for(const seat of [0,1,2,3,1,0]){
    left(seat)
    right(seat)
  }
})
