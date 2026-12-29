import {test} from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {traffic,reserve} from '../src/traffic.js'
import {checksum} from '../src/replay.js'

function field(){
  const game=createGame()
  game.entities=[]
  function add(owner,x,z,type='villager'){
    const e={id:game.nextId++,type,owner,x,z,order:null,hp:65,maxHp:65,cooldown:0}
    game.entities.push(e)
    return e
  }
  return {game,add}
}

function move(game,group,x,z){
  assert.equal(command(game,group[0].owner,{type:'move',ids:group.map(e=>e.id),x,z}),null)
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('opposing mixed groups cross the bridge, preserve clearance and resume mid-route',()=>{
  const {game,add}=field()
  for(let owner=0;owner<2;owner++){
    const side=owner?-1:1
    const group=Array.from({length:10},(_,i)=>add(owner,-29*side+1.25*(i%4-1.5),
      26*side+1.25*(Math.floor(i/4)-1),i%2?'soldier':'villager'))
    move(game,group,29*side,-26*side)
  }
  const slots=game.entities.map(e=>({...e.order}))
  let copy
  for(let t=0;t<400;t++){
    const before=game.entities.map(({x,z})=>({x,z}))
    if(t===100)copy=JSON.parse(JSON.stringify(game))
    if(copy)step(copy)
    step(game)
    for(const [i,e] of game.entities.entries()){
      assert.ok(Math.abs(e.x)<5||Math.abs(e.z)>=4)
      assert.ok(distance(e,before[i])<=(e.type==='soldier'?.450001:.360001))
      for(let j=0;j<i;j++)assert.ok(distance(e,game.entities[j])>=.7)
    }
  }
  assert.equal(checksum(game),checksum(copy))
  for(const [i,e] of game.entities.entries()){
    assert.equal(e.order,null)
    assert.ok(distance(e,slots[i])<.011)
  }
})

test('an occupied destination stops the mover outside the stationary body',()=>{
  const {game,add}=field()
  const mover=add(0,-5,20),guard=add(1,2,20)
  move(game,[mover],guard.x,guard.z)
  for(let t=0;t<80;t++){
    step(game)
    assert.ok(distance(mover,guard)>=.7)
  }
  assert.equal(mover.order,null)
  assert.ok(distance(mover,guard)<1.17)
})

test('overlapping troops from an earlier action can separate again',()=>{
  const {game,add}=field()
  const group=[add(0,-8,14),add(0,-8,14),add(0,-8,14)]
  add(1,20,-21)
  move(game,group,7,14)
  for(let i=0;i<100;i++)step(game)
  for(const member of group)assert.equal(member.order,null)
  assert.ok(distance(group[0],group[1])>1.6)
})

test('hidden plans cannot prevent defeat, started sites still count and legacy replays retain the old rule',()=>{
  for(const legacy of [true,false])for(const planned of [true,false]){
    const game=createGame()
    if(legacy)delete game.movement
    const last=game.entities.find(e=>e.owner===1&&e.type==='barracks')
    game.entities=game.entities.filter(e=>e.owner!==1||e===last)
    Object.assign(last,{hp:1,buildLeft:90,planned})
    step(game)
    assert.equal(game.winner,!legacy&&planned?0:null)
  }
})

test('last seen buildings retain identical optional fields after JSON reload',()=>{
  const {game,add}=field()
  const scout=add(0,0,20)
  add(1,5,20,'barracks')
  const visible=updateVision(game)
  scout.x=40
  const hidden=updateVision(game,visible)
  assert.equal(hidden[0].known.length,1)
  assert.deepEqual(JSON.parse(JSON.stringify(hidden)),hidden)
})

test('200 distinct legal slots remain available on edges, banks and the bridge',()=>{
  const {game,add}=field()
  const group=Array.from({length:200},(_,i)=>add(0,-40+i%20,10+Math.floor(i/20)))
  for(const [x,z] of [[-50,50],[49,4],[-49,-5],[4.99,0],[0,-3.9]]){
    move(game,group,x,z)
    const positions=new Set()
    for(const {order:{x,z}} of group){
      assert.ok(Math.max(Math.abs(x),Math.abs(z))<=50)
      assert.ok(Math.abs(x)<5||Math.abs(z)>=4)
      positions.add([x,z].join())
    }
    assert.equal(positions.size,200)
  }
})

test('a trapped mover waits three ticks, then yields only in movement 3 and later',()=>{
  for(const version of [1,2,3,4,5]){
    const {add,game}=field()
    const mover=add(0,0,0,'soldier')
    mover.order={type:'move'}
    const fixed=[add(1,.7,0),add(1,0,.7),add(1,0,-.7)]
    for(let i=1;i<=4;i++){
      const grid=traffic(game.entities,version)
      mover.x=.45
      reserve(grid,mover,0,0,()=>true)
      assert.equal(mover.x,version>=3&&i===4?-.225:0)
      assert.equal(mover.z,0)
      assert.equal(mover.order.waits,version>=3&&i<4?i:undefined)
      assert.ok(fixed.every(other=>distance(mover,other)>=.7))
    }
  }
})

test('a terrain rejection continues with the next safe turn',()=>{
  const {add,game}=field()
  const mover=add(0,0,0),guard=add(1,.9,0)
  mover.order={type:'move'}
  const grid=traffic(game.entities,5)
  mover.x=.36
  const tried=[]
  reserve(grid,mover,0,0,(_,point)=>{
    tried.push(point)
    return point.z<0
  })
  assert.equal(tried.length,2)
  assert.ok(mover.z<0)
  assert.ok(distance(mover,guard)>=.7)
})
