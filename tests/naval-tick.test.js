import test from 'node:test'
import assert from 'node:assert/strict'
import {damage} from '../src/damage.js'
import {navalStep} from '../src/navy.js'
import {frigates,frigateStatsFor} from '../web/navy.js'
import {hunters} from '../web/submarine.js'

const surface=frigates.map((_,frigateLevel)=>({warRaft:true,frigateLevel}))
const submerged=hunters.map((_,hunterLevel)=>({hunter:true,hunterLevel}))
const armed=[...surface,...submerged]
const civilian={}
const hostile=(_game,a,b)=>a!==b
const bonus=(1<<10)|(1<<11)|(1<<12)|(1<<16) // frigate speed, attack, range and hunter speed

function duel(source,victim,third=0,profile='AoC'){
  const attacker={id:1,type:'boat',owner:0,x:10,z:0,hp:100,cooldown:1,order:{type:'attack',target:2},...source}
  const target={id:2,type:'boat',owner:1,x:11,z:0,hp:1234.5,...victim}
  // A separate friendly observer lets even early rafts engage a visible hunter.
  const detector={id:3,type:'boat',owner:0,x:12,z:0,hp:1000,...submerged[0]}
  const game={settings:{profile},navy:2,submarines:2,tick:73,players:[{civilization:{mask:[0,0,third]}},{}],
    entities:[attacker,target,detector]}
  const byId=new Map(game.entities.map(e=>[e.id,e]))
  const step=()=>navalStep(game,attacker,byId,hostile)
  return {game,attacker,target,detector,step}
}

for(const profile of ['EE','AoC'])for(const third of [0,bonus]){
  test(profile+' naval hits match the combat table for every hull pair, mask '+third,()=>{
    for(const source of armed)for(const victim of [...armed,civilian]){
      const {game,attacker,target,step}=duel(source,victim,third,profile)
      const ship=source.hunter?hunters[source.hunterLevel]:frigateStatsFor(game.players[0],source.frigateLevel)
      const object=victim.hunter?hunters[victim.hunterLevel].object:victim.warRaft?frigates[victim.frigateLevel].object:108
      const points=damage(profile,ship.object,object,{attack:ship.attack})
      const before=target.hp
      step()
      assert.equal(target.hp,before-points,ship.object+' -> '+object)
      assert.equal(attacker.cooldown,ship.reload)
      assert.equal(attacker.facing,Math.PI/2)
      assert.deepEqual(attacker.shot,{tick:73,target:2})
      assert.deepEqual(attacker.order,{type:'attack',target:2})
      target.z=1
      game.tick++
      step()
      assert.equal(attacker.facing,Math.PI/4)
      assert.equal(attacker.cooldown,ship.reload-1)
      assert.equal(target.hp,before-points)
      assert.deepEqual(attacker.shot,{tick:73,target:2})
    }
  })
}

test('revision one ignores later attack bonuses and clears the order on a lethal hit',()=>{
  const {game,attacker,target,step}=duel({warRaft:true},civilian,bonus)
  game.navy=1
  delete game.submarines
  target.hp=13
  step()
  assert.equal(target.hp,1)
  for(let i=1;i<=6;i++){
    game.tick++
    step()
    assert.equal(target.hp,i===6?0:1)
  }
  assert.deepEqual(attacker.shot,{tick:79,target:2})
  assert.equal(attacker.order,null)
  step()
  assert.equal(attacker.cooldown,5)
})

test('lost sonar, diplomacy, sinking or a missing contact stops pursuit without leaking a bearing',()=>{
  for(const source of [surface[0],submerged[1]]){
    for(const reason of ['hidden','friendly','sunk','missing','land']){
      const {attacker,target,detector,step}=duel(source,submerged[0])
      attacker.cooldown=3
      if(reason==='hidden'){detector.hp=0;target.x=30}
      if(reason==='friendly')target.owner=0
      if(reason==='sunk')target.hp=0
      if(reason==='missing')attacker.order.target=999
      if(reason==='land')target.type='villager'
      const before={...target}
      step()
      assert.equal(attacker.order,null,reason)
      assert.equal(attacker.cooldown,2)
      assert.equal(attacker.x,10)
      assert.equal(attacker.facing,undefined)
      assert.equal(attacker.shot,undefined)
      assert.deepEqual(target,before)
    }
  }
})

test('river movement preserves speed bonuses, arrival, and a separate firing tick after approach',()=>{
  for(const [source,third,speed,reach] of [
    [surface[0],0,75,3],[surface[0],bonus,90,3.6],[submerged[0],0,65,7],[submerged[0],bonus,78,7],
  ]){
    const {game,attacker,target,step}=duel(source,civilian,third)
    target.x=10+reach+1
    step()
    assert.equal(attacker.x,10+speed/200)
    assert.equal(attacker.cooldown,0)
    while(attacker.x<11){
      assert.ok(game.tick++<80)
      step()
    }
    assert.ok(Math.abs(attacker.x-11-1e-8)<1e-12)
    assert.equal(attacker.shot,undefined)
    game.tick++
    step()
    assert.deepEqual(attacker.shot,{tick:game.tick,target:2})
    const cooldown=attacker.cooldown
    attacker.order={type:'move',x:attacker.x,z:-0.1}
    step()
    assert.equal(attacker.order,null)
    assert.equal(attacker.z,-0.1)
    assert.equal(attacker.cooldown,cooldown-1)
  }
})

// Snapshot of the pre-migration tick on terrain revision 4. The hunter
// fires before consuming its last two waypoints, the raft on final approach.
test('coastal pursuit preserves the exact first shot on both sides of waypoint exhaustion',()=>{
  for(const [source,tick,x,z,remaining,hp] of [
    [surface[0],157,26.600000008,30.200000006000003,0,988],
    [submerged[0],156,22.949999999999996,29,2,870],
  ]){
    const {game,attacker,target,step}=duel(source,civilian,0,'EE')
    Object.assign(game.settings,{mapType:'generated',terrainVersion:4,terrainKind:1,mapSize:2,mapPlayers:2,seed:42})
    Object.assign(attacker,{x:-1,z:28})
    Object.assign(target,{x:29,z:32,hp:1000})
    for(;game.tick<=tick;game.tick++)step()
    assert.deepEqual(attacker.shot,{tick,target:2})
    assert.deepEqual([attacker.x,attacker.z,attacker.order.path.length,target.hp],[x,z,remaining,hp])
  }
})

test('coastal pursuit stops in firing range of a shallow target',()=>{
  const {game,attacker,target,step}=duel(surface[7],civilian)
  Object.assign(game.settings,{mapType:'generated',terrainVersion:4,terrainKind:1,mapSize:2,mapPlayers:2,seed:42})
  game.navy=3
  Object.assign(attacker,{x:-46.9,z:4.03})
  Object.assign(target,{x:-33,z:29})
  step()
  assert.ok(Array.isArray(attacker.order?.path))
  for(let i=0;i<500&&!attacker.shot;i++)step()
  assert.equal(attacker.shot?.target,target.id)
  assert.ok(Math.hypot(attacker.x-target.x,attacker.z-target.z)<=frigates[7].range)
})

test('a coastal hunter closes on a shallow contact from its own lane',()=>{
  const {game,attacker,target,step}=duel(submerged[0],civilian)
  Object.assign(game.settings,{mapType:'generated',terrainVersion:4,terrainKind:1,mapSize:2,mapPlayers:2,seed:42})
  game.submarines=3
  game.navy=3
  Object.assign(attacker,{x:-47.15,z:4.78})
  Object.assign(target,{x:-33,z:29})
  step()
  assert.ok(Array.isArray(attacker.order?.path))
  const {portX,portZ}=attacker.order
  assert.ok(Math.hypot(portX-target.x,portZ-target.z)>0)
  for(let i=0;i<500&&!attacker.shot;i++)step()
  assert.equal(attacker.shot?.target,target.id)
  assert.ok(Math.hypot(attacker.x-target.x,attacker.z-target.z)<=hunters[0].range)
})
