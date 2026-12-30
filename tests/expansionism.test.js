import test from 'node:test'
import assert from 'node:assert/strict'
import {miningSite} from '../src/bot-sites.js'
import {command} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {foundation} from '../web/civic.js'
import {moraleZones} from '../web/morale.js'
import {refund} from '../web/construction.js'
import {presetMatch,send,tick,verify} from './preset-match.mjs'

const build={type:'build',ids:[3],kind:'settlement',x:-17.125,z:8.625}
const train=id=>({type:'train',ids:[id],kind:'villager'})
const start=()=>presetMatch('AoC',19,1)

test('Expansionism builds a working town on the exact order coordinates, then trains and staffs',()=>{
  const data=start(),g=data.game
  assert.equal(g.construction,3)
  const fog=updateVision(g)
  assert.equal(foundation(playerView(g,0,fog[0]),0),'town')
  assert.equal(playerView(g,1,fog[1]).construction,undefined)
  assert.equal(foundation(g,1),'settlement')
  assert.equal(command(g,0,{...build,kind:'town'}),'invalid')
  send(data,build)
  const site=g.entities.at(-1),id=site.id
  assert.deepEqual([site.type,site.x,site.z,site.staff,site.buildLeft,site.maxHp],['town',build.x,build.z,5,90,4000])
  assert.equal(g.players[0].wood,14900)
  assert.equal(command(g,0,train(id)),'site')
  assert.equal(command(g,0,{type:'populate',target:id,ids:[4]}),'site')
  assert.ok(!moraleZones(g.entities).some(zone=>zone.id===id))
  tick(g,42)
  assert.ok(site.hp>1&&site.buildLeft>0)
  verify(data)
  tick(g,140)
  assert.equal(site.hp,site.maxHp)
  assert.equal(site.buildLeft,0)
  assert.ok(moraleZones(g.entities).some(zone=>zone.id===id))
  assert.equal(g.entities.filter(e=>e.type==='villager'&&e.owner===0).length,4)
  send(data,train(id))
  tick(g,70)
  assert.equal(g.entities.filter(e=>e.type==='villager'&&e.owner===0).length,5)
  send(data,{type:'populate',target:id,ids:[4]})
  tick(g,90)
  assert.equal(site.staff,6)
  verify(data)
})

test('abandoning a planned or partly built center returns only unused wood',()=>{
  for(const time of [0,42]){
    const data=start(),g=data.game
    send(data,build)
    const site=g.entities.at(-1)
    tick(g,time)
    const value=refund(site,'wood',g.forts,g.players[0])
    assert.ok(time?value>0&&value<100:value===100)
    send(data,{type:'abandon',ids:[site.id]})
    assert.equal(g.players[0].wood,14900+value)
    assert.ok(!g.entities.includes(site))
    tick(g,5)
    verify(data)
  }
})

test('older construction, base game and other presets still build settlements',()=>{
  for(const [profile,preset] of [['AoC',19],['EE',19],['AoC',21]]){
    const data=presetMatch(profile,preset,1),g=data.game
    if(preset===19&&profile==='AoC')data.replay.initial.game.construction=g.construction=2
    assert.equal(g.construction,2)
    send(data,build)
    assert.equal(g.entities.at(-1).type,'settlement')
    tick(g,160)
    verify(data)
  }
})

test('construction revision, founding stage and staff cannot be changed in a save',()=>{
  const data=start()
  send(data,build)
  tick(data.game,45)
  for(const change of [s=>s.game.construction=2,s=>s.game.entities.at(-1).type='settlement',
    s=>s.game.entities.at(-1).staff=14]){
    const copy=structuredClone(data)
    change(copy)
    assert.throws(()=>checkSave(copy),IncompatibleSave)
  }
})

test('mining AI builds a direct center and counts it as a depot',()=>{
  const data=presetMatch('AoC',19,3),g=data.game
  const plan=()=>{
    const view=playerView(g,0,updateVision(g,[],true)[0],true)
    const own=view.entities.filter(e=>e.owner===0)
    const town=own.find(e=>e.type==='town'),worker=own.find(e=>e.type==='villager')
    const iron=view.entities.find(e=>e.type==='iron')
    return miningSite(view,town,[{...worker,order:{type:'gather',target:iron.id,returning:false}}],[iron],own,[])
  }
  const order=plan()
  assert.equal(order?.kind,'settlement')
  send(data,order)
  const site=g.entities.at(-1)
  tick(g,260)
  assert.equal(site.type,'town')
  assert.equal(site.buildLeft,0)
  assert.equal(plan(),undefined)
  verify(data)
})
