import test from 'node:test'
import assert from 'node:assert/strict'
import {canTarget,playerView,seesContact,updateVision,visionAt} from '../src/visibility.js'
import {botCommands} from '../src/bot.js'
import {createGame,command,step} from '../src/sim.js'
import {landPoint,landSegment} from '../web/terrain-rules.js'

const settings=(mapSize,terrainKind=3)=>({mapType:'generated',mapSize,terrainKind,mapPlayers:2,seed:42})
const unit=(id,owner,x,z,type='soldier')=>({type,id,owner,x,z,hp:100})
const widths=[128,160,208,272,352,448,768,1024]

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

test('computer builds and explores on dry ground beyond the old river boundary',()=>{
  for(const size of [5,6,7])for(const kind of [1,3,6]){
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
