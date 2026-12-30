import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {presetChoice} from "../web/civilizations.js"

const tick=(g,n)=>{while(n-->0)step(g)}
function send(data,cmd,player=0){
  assert.equal(command(data.game,player,cmd),null,JSON.stringify(cmd))
  recordOrder(data,player,data.replay.orders.length+1,cmd)
}
function verify(data){
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(data.game))
  return saved
}
function start(profile='AoC',preset=16,startEpoch=4){
  const game=createGame(2,{profile,startEpoch,civilizations:'preset',stock:'deathmatch',wonderTarget:1,wonderSeconds:60})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  for(const i of [0,1])submit(i,{type:'civilization',choice:presetChoice(profile,i?2:preset)})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  return room.data
}
test('Metallurgy pays for a prophet with both metals and restores both on cancellation',()=>{
  const data=start(),g=data.game,p=g.players[0]
  assert.equal(p.metallurgy,1)
  assert.equal(g.players[1].metallurgy,undefined)
  send(data,{type:'build',kind:'temple',ids:[3],x:-10.125,z:8.25})
  tick(g,320)
  const temple=g.entities.find(e=>e.type==='temple')
  const train={type:'train',kind:'prophet',ids:[temple.id]}
  p.gold=100
  p.iron=99
  const food=p.food
  assert.ok(command(g,0,train))
  assert.deepEqual([p.gold,p.iron,p.food],[100,99,food])
  p.iron=100
  data.replay=recordFrom(g,data.fog)
  send(data,train)
  step(g)
  assert.deepEqual([p.gold,p.iron,temple.queue[0].metalShift],[0,0,-100])
  const saved=verify(data)
  saved.game.entities.find(e=>e.id===temple.id).queue[0].metalShift=-201
  assert.throws(()=>checkSave(saved),IncompatibleSave)
  send(data,{...train,type:'cancel'})
  step(g)
  assert.deepEqual([p.gold,p.iron,p.food],[100,100,food])
  verify(data)
})
const wonder={type:'build',kind:'ishtar',ids:[3,4,5,6],x:-23.83720930232552,z:9.883720930232684}
test('Metallurgy keeps a mixed foundation receipt through save and abandonment',()=>{
  const data=start('AoC',16,14),g=data.game,p=g.players[0]
  p.iron=100
  p.gold=400
  data.replay=recordFrom(g,data.fog)
  send(data,wonder)
  const site=g.entities.at(-1)
  assert.deepEqual([p.gold,p.iron,site.metalShift],[0,0,400])
  step(g)
  const saved=verify(data)
  delete saved.replay.initial.game.players[0].metallurgy
  assert.throws(()=>checkSave(saved),IncompatibleSave)
  send(data,{type:'abandon',ids:[site.id]})
  step(g)
  assert.deepEqual([p.gold,p.iron],[400,100])
  verify(data)
})
for(const [profile,id] of [['EE',16],['AoC',15],['AoC',16]]){
  test(profile+' '+id+' without a new metallurgy flag cannot substitute gold',()=>{
    const data=start(profile,id,14),g=data.game,p=g.players[0]
    if(profile==='AoC'&&id===16)delete p.metallurgy
    assert.equal(p.metallurgy,undefined)
    p.iron=0
    data.replay=recordFrom(g,data.fog)
    const stock=structuredClone(p)
    assert.ok(command(g,0,wonder))
    assert.deepEqual(p,stock)
    verify(data)
  })
}

test('batch receipts preserve individual metal substitutions and replay order',()=>{
  const data=start(),game=data.game,p=game.players[0]
  send(data,{type:'build',kind:'temple',ids:[3],x:-10.125,z:8.25})
  tick(game,320)
  const temple=game.entities.find(e=>e.type==='temple')
  const ids=[temple.id],kind='prophet'
  p.gold=250
  p.iron=350
  data.replay=recordFrom(game,data.fog)
  const single=structuredClone(game)
  for(let i=0;i<3;i++)assert.equal(command(single,0,{type:'train',ids,kind}),null)
  send(data,{type:'trainFive',version:1,ids,kind})
  assert.equal(checksum(game),checksum(single))
  assert.deepEqual(temple.queue.map(job=>job.metalShift??0),[0,-150,-200])
  assert.deepEqual([p.gold,p.iron],[0,0])
  step(game)
  verify(data)
  send(data,{type:'dequeue',version:1,ids,kind,unit:null,index:1,length:3})
  assert.deepEqual([p.gold,p.iron],[50,150])
  assert.deepEqual(temple.queue.map(job=>job.metalShift??0),[0,-200])
  step(game)
  verify(data)
})
