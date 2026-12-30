import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,step,command} from '../src/sim.js'
import {playerView} from '../src/visibility.js'
import {fishingModel,fishingPose} from '../web/fishing.js'
import {syncWatch} from '../web/deck-motion.js'
import {frigates} from '../web/navy.js'
import {kernel} from '../web/kernel.js'

const ship=level=>fishingModel('boat',0x4398cc,false,0,13,true,level)
const watch=root=>root.getObjectByName('deck-watch').children[0]
function weights(root,tick,distance=9,lite=false){
  fishingPose(root,{id:5,type:'boat',warRaft:true},tick/10,distance,lite,tick)
  const values=watch(root).morphTargetInfluences
  assert.ok(values.every(x=>x>=0&&x<=1))
  assert.ok(values.reduce((a,b)=>a+b,0)<=1+1e-10)
  return [...values]
}

test('all six watches share pose buffers but have independent influences and planted feet',()=>{
  for(let level=5;level<=10;level++){
    const a=ship(level),b=ship(level)
    const mesh=watch(a),g=mesh.geometry
    assert.equal(g,watch(b).geometry)
    assert.notEqual(mesh.morphTargetInfluences,watch(b).morphTargetInfluences)
    assert.deepEqual(mesh.morphTargetDictionary,{work:0,port:1,starboard:2,brace:3})
    for(const key of ['position','normal'])for(const target of g.morphAttributes[key]){
      assert.equal(target.count,g.attributes[key].count)
      assert.ok(target.array.every(Number.isFinite))
    }
    const p=g.attributes.position
    for(const target of g.morphAttributes.position){
      let planted=0,active=0
      for(let i=0;i<p.count;i++){
        const d=Math.hypot(p.getX(i)-target.getX(i),p.getY(i)-target.getY(i),p.getZ(i)-target.getZ(i))
        if(p.getY(i)<.008){assert.equal(d,0);planted++}
        if(d>.005)active++
      }
      assert.ok(planted>10&&active>300)
    }
    weights(a,4)
    assert.deepEqual(watch(b).morphTargetInfluences,[0,0,0,0])
  }
})

test('helm takes the short arc, salvo overrides helm, seek clears history and distance skips work',()=>{
  for(const level of [5,8]){
    const a=ship(level),rig=a.children[0]
    const sync=(tick,facing,shot=false,continuous=true)=>syncWatch(rig,{
      facing,shot:shot?{tick,target:4}:undefined,
      get order(){throw Error('private order')},get cooldown(){throw Error('private cooldown')}
    },tick,continuous)
    sync(80,Math.PI-.01,false,false)
    sync(81,-Math.PI+.01)
    assert.deepEqual(weights(a,82).slice(1),[0,0,0])
    sync(82,-1)
    const lean=weights(a,level===5?85:84)
    assert.deepEqual(lean,[0,1,0,0])
    sync(86,-3)
    assert.equal(weights(a,88)[2]>0,true)
    sync(89,-3,true)
    const peak=level===5?90.5:90
    assert.deepEqual(weights(a,peak),[0,0,0,1])
    for(let i=0;i<140;i++)weights(a,89+i/10)
    assert.deepEqual(weights(a,peak),[0,0,0,1])
    sync(80,0,false,false)
    assert.deepEqual(weights(a,peak).slice(1),[0,0,0])
    const rest=weights(a,80)
    sync(81,2,true)
    assert.deepEqual(weights(a,82,48),rest)
    assert.deepEqual(weights(a,82,9,true),rest)
    assert.ok(weights(a,82)[3]>.5)
  }
})

for(const profile of ['EE','AoC'])test(profile+' only a publicly visible naval hit triggers the other seat’s watch',()=>{
  const game=createGame(3,{profile,startEpoch:13})
  const add=(owner,x)=>{
    const level=7,hp=frigates[level].hp
    game.players[owner].frigateLevel=level
    const boat={id:game.nextId++,owner,x,z:0,type:'boat',warRaft:true,frigateLevel:level,hp,maxHp:hp,cooldown:0}
    game.entities.push(boat)
    return boat
  }
  const a=add(0,-17),b=add(1,-12)
  assert.equal(command(game,0,{type:'attack',ids:[a.id],target:b.id}),null)
  step(game)
  assert.equal(a.shot.target,b.id)
  const grid=Array(10000).fill('0')
  grid[kernel.vision_index(a.x,a.z,100)]='2'
  for(const visible of [false,true]){
    if(visible)grid[kernel.vision_index(b.x,b.z,100)]='2'
    const contact=playerView(game,2,{vision:grid.join(''),known:[]}).entities.find(e=>e.id===a.id)
    assert.ok(contact&&!contact.order&&!contact.cooldown)
    const model=ship(7)
    syncWatch(model.children[0],contact,game.tick,false)
    assert.equal(weights(model,game.tick+1.5)[3],Number(visible))
  }
})
