import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {moraleFor,moraleZones,within} from '../web/morale.js'

const town={id:1,type:'town',x:0,z:0,owner:0,hp:100}
const capital={...town,id:2,type:'capital',x:8}
const house={...town,id:3,type:'house',x:4}
const unit={...town,id:4,type:'villager'}

test('house tiles and continuous mobile coordinates have distinct square edges',()=>{
  for(const [x,z,max] of [[.25,.5,39],[.2501,.5,40],[.5,.7499,40],[.5,.75,39]]){
    const [zone]=moraleZones([{...town,x:30+x,z:30+z}])
    for(const k of [19.999,20,max+.999,max+1]){
      assert.equal(within(zone,{x:k,z:k}),k>=20&&k<max+1)
    }
    for(const dx of [-10.01,-10,10,10.01]){
      assert.equal(moraleFor([{...zone,level:1}],{...unit,x:zone.x+dx,z:zone.z-10}),Math.abs(dx)<=10?1:0)
    }
  }
})

test('overlapping centres share completed houses and grant only the better level',()=>{
  const entities=[town,capital,house,{...house,x:15},{...house,hp:0},{...house,buildLeft:1},
    {...house,remembered:true},{...house,owner:1}]
  const zones=moraleZones(entities)
  assert.deepEqual(zones.map(z=>z.level),[1,2])
  assert.equal(moraleFor(zones,unit),2)
  assert.equal(moraleFor(zones,{...unit,x:-3}),1)
  assert.equal(moraleFor(zones,{...unit,owner:1}),0)
  assert.equal(moraleFor(zones,town),0)
  assert.equal(moraleFor(moraleZones([{...town,hp:0},house]),unit),0)
})

test('scenario and tournament share limits, standard grants two additional levels',()=>{
  const entities=[town,capital,...Array.from({length:7},(_,i)=>({...house,id:i+5,z:i}))]
  for(const mode of ['scenario','tournament','standard']){
    assert.deepEqual(moraleZones(entities,mode).map(z=>z.level),mode==='standard'?[4,6]:[2,4])
  }
  assert.throws(()=>createGame(2,{moraleMode:'invalid'}),/moraleMode/)
})

test('house payments and partial refunds cover wood and stone independently',()=>{
  const game=createGame(),p=game.players[0]
  const build={type:'build',ids:[game.entities[2].id],kind:'house',x:-17,z:10}
  p.stone=39
  assert.equal(command(game,0,build),'resources')
  assert.deepEqual([p.wood,p.stone],[550,39])
  p.stone=40
  assert.equal(command(game,0,build),null)
  assert.deepEqual([p.wood,p.stone],[500,0])
  const site=game.entities.at(-1)
  for(let i=0;i<24;i++)step(game)
  assert.ok(site.buildLeft>0&&site.buildLeft<70)
  assert.equal(command(game,0,{type:'abandon',ids:[site.id]}),null)
  assert.deepEqual([p.wood,p.stone],[500+Math.floor(50*site.buildLeft/70),Math.floor(40*site.buildLeft/70)])
})

test('queued houses and mode survive a serialized replay',()=>{
  const game=createGame(2,{profile:'AoC',moraleMode:'standard'})
  const data={game,replay:recordFrom(game,updateVision(game))}
  for(const x of [-17,-12]){
    const cmd={type:'build',kind:'house',ids:[game.entities[2].id],x,z:10,append:true}
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,0,cmd)
  }
  for(let i=0;i<200;i++)step(game)
  assert.equal(moraleZones(game.entities)[0].level,2)
  assert.equal(checksum(replay(JSON.parse(JSON.stringify(data.replay)),game.tick)),checksum(game))
})
