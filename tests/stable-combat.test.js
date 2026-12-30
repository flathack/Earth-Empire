import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Scene,Vector3} from 'three'
import {createGame,command,step} from '../src/sim.js'
import {equip} from '../src/army.js'
import {playerView,updateVision} from '../src/visibility.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {cavalryById} from '../web/stable.js'
import {fireEffects} from '../web/fire.js'
import {sounds} from '../web/sound-events.js'

function encounter(profile,kind){
  const unit=cavalryById.get(kind)
  const game=createGame(2,{profile,startEpoch:unit.from,stock:'deathmatch'})
  const rider=game.entities.find(e=>e.type==='soldier'&&e.owner===0)
  const [target,near]=game.entities.filter(e=>e.type==='villager'&&e.owner===1)
  equip(rider,unit)
  Object.assign(rider,{x:-25,z:20})
  Object.assign(target,{x:rider.x+unit.range,z:20})
  Object.assign(near,{x:target.x,z:21})
  const fog=updateVision(game)
  const data={version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
  const cmd={type:'attack',ids:[rider.id],target:target.id}
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  step(game)
  data.fog=updateVision(game,fog)
  return {game,data,rider,target,near}
}

for(const profile of ['EE','AoC']){
  test(profile+' thrown spear survives loading and only hits the primary footprint',()=>{
    const {game,data,rider,target,near}=encounter(profile,'persian-cavalry')
    assert.equal(rider.cooldown,4)
    assert.equal(rider.shot.flight,3)
    assert.equal(target.hp,target.maxHp)
    assert.equal(game.projectiles.length,1)
    const view=playerView(game,0,data.fog[0])
    const soundsAtLaunch=sounds(data.replay.initial.game,view,0,{x:rider.x,z:rider.z,distance:20,yaw:0})
    assert.ok(soundsAtLaunch.some(e=>e.kind==='strike'))
    assert.ok(!soundsAtLaunch.some(e=>e.kind==='cannon'))
    assert.equal(view.projectiles,undefined)
    assert.equal(view.entities.find(e=>e.id===rider.id).shot.flight,3)
    const restored=JSON.parse(JSON.stringify(data))
    checkSave(restored)
    const forged=structuredClone(restored)
    forged.game.projectiles[0].due++
    assert.throws(()=>checkSave(forged),IncompatibleSave)
    const legacy=structuredClone(restored)
    delete legacy.replay
    legacy.game.stable=1
    legacy.game.entities=legacy.game.entities.filter(e=>e.id!==rider.id)
    assert.throws(()=>checkSave(legacy),IncompatibleSave)
    for(let i=2;i<=4;i++){
      step(game)
      step(restored.game)
      assert.equal(checksum(game),checksum(restored.game))
      assert.equal(target.maxHp-target.hp,i===4?36:0)
      assert.equal(near.hp,near.maxHp)
    }
    assert.equal(game.projectiles,undefined)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })

  test(profile+' evading the spear leaves a replacement on the landing point unharmed',()=>{
    const {game,target,near}=encounter(profile,'persian-cavalry')
    target.z+=2
    near.z=20
    while(game.tick<4)step(game)
    assert.deepEqual([target.hp,near.hp],[target.maxHp,near.maxHp])
    assert.equal(game.projectiles,undefined)
  })

  for(const [kind,cooldown,damage] of [['carabineer',10,41],['dragoon',6,49]])
    test(profile+' '+kind+' musket resolves immediately without ground impact',()=>{
      const {game,data,rider,target,near}=encounter(profile,kind)
      assert.equal(rider.shot.tick,1)
      assert.equal(rider.shot.flight,undefined)
      assert.equal(rider.cooldown,cooldown)
      assert.equal(game.projectiles,undefined)
      assert.equal(target.maxHp-target.hp,damage)
      assert.equal(near.hp,near.maxHp)
      checkSave(data)
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    })
}

test('mounted spear follows the confirmed arc and carbine effects use the muzzle',()=>{
  const scene=new Scene(),show=fireEffects(scene,()=>0)
  const source=new Object3D(),victim=new Object3D(),rider=new Object3D()
  const nodes=new Map([[1,source],[2,victim]])
  source.userData.rider=rider
  rider.userData.gear='spear'
  source.userData.shot={tick:1,target:2,flight:3,sx:0,sz:0,x:0,z:5}
  show(nodes,0,1)
  const trace=scene.children[0]
  assert.equal(trace.geometry.type,'LatheGeometry')
  assert.ok(trace.material.vertexColors)
  assert.ok(trace.position.distanceTo(new Vector3(.224,2.101,.455))<1e-8)
  source.position.x=5
  victim.position.x=9
  show(nodes,0,2.5)
  assert.equal(trace.position.x,.112)
  assert.ok(Math.abs(trace.position.z-2.7275)<1e-8)
  const tangent=new Vector3(0,1,0).applyQuaternion(trace.quaternion)
  assert.ok(tangent.distanceTo(new Vector3(-.224,-2.001,4.545).normalize())<1e-8)
  show(nodes,0,4)
  assert.equal(trace.visible,false)
  rider.userData.gear='musket'
  source.userData.shot={tick:5,time:100,target:2}
  show(nodes,100,5)
  assert.deepEqual(trace.position.toArray(),[5.219,2.003,.826])
  assert.equal(scene.children.filter(e=>e.isSprite&&e.visible).length,2)
  nodes.delete(2)
  show(nodes,101,5)
  assert.ok(scene.children.every(e=>!e.visible))
})
