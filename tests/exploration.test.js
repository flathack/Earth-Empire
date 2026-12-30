import test from 'node:test'
import assert from 'node:assert/strict'
import {canTarget,playerView,updateVision,visionAt} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {replayCursor} from '../src/replay.js'
import {presetMatch,send,tick,verify} from './preset-match.mjs'

function promote(data,count){
  const g=data.game,base=g.entities[0]
  send(data,{type:'build',ids:[3],kind:'settlement',x:-17.125,z:8.625})
  const site=g.entities.at(-1)
  tick(g,160)
  const worker=()=>g.entities.find(e=>e.type==='villager'&&e.owner===0)
  for(let n=1;n<=count;n++){
    if(!worker()){
      send(data,{type:'train',ids:[base.id],kind:'villager'})
      tick(g,60)
    }
    send(data,{type:'populate',target:site.id,ids:[worker().id]})
    for(let i=0;i<100&&site.staff<n;i++)tick(g,1)
    assert.equal(site.staff,n)
    if(n!==5&&n!==15)assert.equal(g.surveys,undefined)
  }
  return site
}

for(const [epoch,count] of [[6,5],[10,15]])test('promotion charts terrain only at staff '+count,()=>{
  const data=presetMatch('AoC',8,epoch),g=data.game
  const enemy=g.entities.find(e=>e.owner===1&&e.type==='town')
  const before=updateVision(g)
  assert.equal(visionAt(before[0],enemy.x,enemy.z),'0')
  const site=promote(data,count)
  assert.deepEqual(g.surveys,[{owner:0,x:site.x,z:site.z,radius:50}])
  data.fog=updateVision(g,before)
  const fog=data.fog[0],view=playerView(g,0,fog)
  assert.equal(visionAt(view,enemy.x,enemy.z),'1')
  assert.equal(visionAt(view,site.x,site.z),'2')
  assert.equal(visionAt(data.fog[1],site.x,site.z),'0')
  assert.ok(!view.entities.some(e=>e.id===enemy.id))
  assert.ok(!fog.known.some(e=>e.id===enemy.id))
  assert.equal(canTarget(g,fog,{type:'attack',target:enemy.id},0),false)
  const saved=verify(data)
  assert.equal(visionAt(saved.fog[0],enemy.x,enemy.z),'1')
  saved.game.surveys[0].radius=500
  assert.throws(()=>checkSave(saved),IncompatibleSave)
  tick(g,1)
  assert.equal(g.surveys,undefined)
  assert.equal(visionAt(updateVision(g)[0],enemy.x,enemy.z),'0')
  assert.equal(visionAt(updateVision(g,data.fog)[0],enemy.x,enemy.z),'1')
  const replayed=replayCursor(data.replay)(g.tick)
  assert.equal(visionAt(replayed.fog[0],enemy.x,enemy.z),'1')
})

test('no pulse outside epochs VI–X, for old matches, EE or other presets',()=>{
  for(const [profile,preset,epoch,legacy] of [['AoC',8,5],['AoC',8,11],['AoC',8,6,true],['EE',8,6],['AoC',9,6]]){
    const data=presetMatch(profile,preset,epoch)
    if(legacy){
      delete data.game.players[0].exploration
      delete data.replay.initial.game.players[0].exploration
    }
    promote(data,5)
    assert.equal(data.game.surveys,undefined)
    const saved=verify(data)
    saved.game.players[0].exploration=2
    assert.throws(()=>checkSave(saved),IncompatibleSave)
  }
})
