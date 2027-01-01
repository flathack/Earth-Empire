import test from 'node:test'
import assert from 'node:assert/strict'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {configure,chat} from '../src/lobby.js'
import {createGame} from '../src/sim.js'
import {recordFrom} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'

function setup(){
  const game=createGame(3),fog=updateVision(game)
  const data={version:1,seats:['a','b','c'],game,fog,replay:recordFrom(game,fog),lobby:[0,1,1]}
  return {data,ready:[true,true,false],clients:new Map([0,1,2].map(i=>[i,{readyState:1}]))}
}

test('failed save cannot publish new teams or launch a non-durable match',()=>{
  const room=setup(),before=structuredClone(room.data)
  assert.ok(configure(room,2,{type:'team',team:2},()=>false))
  assert.deepEqual(room.data,before)
  configure(room,2,{type:'ready',ready:true})
  assert.ok(configure(room,0,{type:'start'},()=>false))
  assert.deepEqual(room.data,before)
  assert.deepEqual(room.ready,[false,false,false])
})

test('incompatible lobby and running team saves are refused',()=>{
  const room=setup()
  checkSave(room.data)
  for(const lobby of [null,[0,1],[0,1,-1],[0,1,3],[0,1,1.1],[0,'1',2]]){
    assert.throws(()=>checkSave({...room.data,lobby}),IncompatibleSave)
  }
  assert.throws(()=>checkSave({...room.data,solo:true}),IncompatibleSave)
  assert.throws(()=>checkSave({...room.data,game:{...room.data.game,tick:1}}),IncompatibleSave)
  configure(room,2,{type:'ready',ready:true})
  configure(room,0,{type:'start'},()=>true)
  checkSave(room.data)
  assert.deepEqual(room.data.game.teams,[0,1,1])
  for(const teams of [[1,1,1],[0,1,2],undefined]){
    assert.throws(()=>checkSave({...room.data,game:{...room.data.game,teams}}),IncompatibleSave)
  }
})

test('all four chat audiences route by seat and never disclose private recipients',()=>{
  const room=setup()
  delete room.data.lobby
  room.data.game.teams=[0,0,1]
  const received=[]
  for(const [id,peer] of room.clients){
    peer.bufferedAmount=0
    peer.send=raw=>received.push([id,JSON.parse(raw)])
  }
  function send(channel,recipients,expected){
    received.length=0
    const err=chat(room,0,{type:'chat',player:1,text:'Hello',channel,recipients})
    if(!expected){
      assert.equal(err,'chat')
      assert.equal(received.length,0)
      return
    }
    assert.equal(err,undefined)
    assert.deepEqual(received.map(([id])=>id),expected)
    for(const [,msg] of received){
      assert.equal(msg.player,0)
      assert.ok(!('recipients' in msg))
    }
  }
  send('allies',undefined,[0,1])
  send('enemies',undefined,[0,2])
  send('all',undefined,[0,1,2])
  send('custom',[2],[0,2])
  for(const bad of [[],undefined,[3],[1.5],['2'],[-1]])send('custom',bad)
  send('wrong')
  send('allies',[2])
  room.data.game.players[2].resigned=true
  send('custom',[2],[0])
  send('all',undefined,[0,1])
  room.data.game.players[0].resigned=true
  send('all')
  send(undefined,undefined,[0,2])
  delete room.data.game.teams
  send(undefined,undefined,[0,2])
})

test('failed seat release preserves key, votes and socket until a durable replacement',()=>{
  const room=setup()
  room.ready[0]=false
  let code
  room.clients.get(1).close=value=>code=value
  const release={type:'slot',seat:1,role:'computer',confirm:true}
  const before=structuredClone(room.data)
  assert.ok(configure(room,0,release,()=>false))
  assert.deepEqual(room.data,before)
  assert.equal(code,undefined)
  assert.equal(room.ready[1],true)
  assert.equal(configure(room,0,release,data=>{
    checkSave(data)
    assert.equal(data.seats[1],null)
    assert.equal(code,undefined)
    return true
  }),undefined)
  assert.equal(code,4002)
  assert.equal(room.clients.has(1),false)
  assert.deepEqual(room.ready,[false,false,false])
})

test('inconsistent seat credentials and replay roles cannot be loaded',()=>{
  const room=setup()
  room.ready.fill(false)
  room.clients.delete(1)
  configure(room,0,{type:'slot',seat:1,role:'closed',confirm:true},()=>true)
  checkSave(room.data)
  const checkBad=data=>assert.throws(()=>checkSave(data),IncompatibleSave)
  checkBad({...room.data,seats:['a','stale','c']})
  checkBad({...room.data,roles:['human','bad','human']})
  checkBad({...room.data,roles:['closed','closed','human']})
  room.ready=[true,false,true]
  configure(room,0,{type:'start'},()=>true)
  const data=room.data
  assert.deepEqual(data.game.roles,['human','closed','human'])
  checkSave(data)
  checkBad({...data,game:{...data.game,roles:['human','computer','human']}})
  checkBad({...data,game:{...data.game,roles:undefined}})
  checkBad({...data,roles:data.game.roles})
})

test('solo saves with assigned roles need an occupied human seat',()=>{
  const game=createGame(2)
  game.roles=['human','computer']
  const fog=updateVision(game)
  const data={version:1,game,solo:true,seats:['local','computer'],fog,replay:recordFrom(game,fog)}
  checkSave(data)
  for(const key of [null,'',false,42]){
    assert.throws(()=>checkSave({...data,seats:[key,'computer']}),/Ungültige Platzvergabe/)
  }
})
