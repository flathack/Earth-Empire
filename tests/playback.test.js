import {orderSender} from './helpers/orders.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter,on,once} from 'node:events'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {WebSocket} from 'ws'
import {createMatchServer} from '../src/server.js'
import {createGame,command,step} from '../src/sim.js'
import {updateVision,playerView} from '../src/visibility.js'
import {recordFrom,recordOrder,checkpoint} from '../src/replay.js'
import {saveMatch} from '../src/saves.js'

// Keep wire order, including packets arriving together with the welcome.
// A connection can span many seeks. Bound each expected reply, including
// the time spent skipping packets that fail the predicate.
function playbackReader(ws){
  const controller=new AbortController()
  const packets=on(ws,'message',{close:['close'],signal:controller.signal})
  let viewing=false
  async function read(type,check=()=>true){
    const timer=setTimeout(()=>controller.abort(),10000)
    try{
      for(;;){
        const {done,value}=await packets.next()
        assert.ok(!done,'socket closed waiting for '+type)
        const packet=JSON.parse(value[0])
        if(packet.type==='state')assert.ok(!viewing,'live state interrupted playback')
        if(packet.type==='error'&&type!=='error')assert.fail(packet.message)
        if(packet.type!==type)continue
        if(type==='playback')viewing=!packet.error
        if(check(packet))return packet
      }
    }catch(error){
      if(controller.signal.aborted)throw new Error('Timed out waiting for '+type,{cause:error})
      throw error
    }finally{clearTimeout(timer)}
  }
  return {read,stopViewing(){viewing=false}}
}

test('replay replies have independent deadlines even on a long connection',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const ws=new EventEmitter(),{read}=playbackReader(ws)
  for(const tick of [80,140]){
    const reply=read('playback')
    t.mock.timers.tick(9000)
    ws.emit('message',JSON.stringify({type:'playback',tick}))
    assert.equal((await reply).tick,tick)
  }
  ws.emit('close')
})

test('intermediate playback frames cannot extend the deadline for a missing reply',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const ws=new EventEmitter(),{read}=playbackReader(ws)
  const reply=read('playback',p=>p.tick===200)
  t.mock.timers.tick(9000)
  ws.emit('message',JSON.stringify({type:'playback',tick:140}))
  await Promise.resolve()
  t.mock.timers.tick(1000)
  await assert.rejects(reply,/Timed out waiting for playback/)
  assert.equal(ws.listenerCount('message'),0)
})

async function setup(t){
  const saveDir=await mkdtemp(join(tmpdir(),'earth-playback-'))
  const file=join(saveDir,'river.json')
  let server
  async function stop(){
    if(server)await server.shutdown()
    server=null
  }
  t.after(async()=>{
    await stop()
    await rm(saveDir,{recursive:true,force:true})
  })
  async function connect(token){
    if(!server){
      server=await createMatchServer({saveDir})
      server.listen(0,'127.0.0.1')
      await once(server,'listening')
    }
    const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/ws')
    await once(ws,'open')
    const send=orderSender(ws)
    const {read,stopViewing}=playbackReader(ws)
    send({type:'join',room:'river',token})
    const welcome=await read('welcome')
    const play=(action,options={})=>{
      if(action==='stop')stopViewing()
      send({type:'playback',action,...options})
      return read(action==='stop'?'state':'playback')
    }
    return {read,send,play,token:welcome.token}
  }
  return {file,connect,stop,snapshot:()=>readFile(file,'utf8')}
}

test('live matches refuse playback and remain playable',async t=>{
  const server=await setup(t)
  const a=await server.connect()
  const {game}=await a.read('state')
  assert.deepEqual(await a.play('start'),{type:'playback',error:true})
  const town=game.entities.find(e=>e.type==='town'&&e.owner===0)
  a.send({type:'command',seq:1,cmd:{type:'train',kind:'villager',ids:[town.id]}})
  await a.read('state',s=>s.game.players[0].food===game.players[0].food-50)
  a.send({type:'command',seq:2,cmd:{type:'resign'}})
  const end=await a.read('state',s=>s.game.winner===1)
  const first=await a.play('start')
  assert.equal(first.game.tick,0)
  assert.equal(first.end,end.game.tick)
  assert.equal(first.speed,0)
  await server.stop()
  const saved=await server.snapshot()
  const again=await server.connect(a.token)
  const restored=await again.play('start')
  assert.deepEqual(restored,first)
  await server.stop()
  assert.equal(await server.snapshot(),saved)
})

// Imported recordings can start later than tick zero. Include a production
// order and a checkpoint between the start and the resignation.
function fixture(profile){
  const game=createGame(2,{profile,revealMap:true})
  game.tick=80
  const data={version:1,seats:[null,null],game,fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  function order(player,cmd){
    assert.equal(command(game,player,cmd),null)
    recordOrder(data,player,1,cmd)
  }
  while(game.tick<=260){
    if(game.tick===90){
      const town=game.entities.find(e=>e.type==='town'&&e.owner===0)
      order(0,{type:'train',kind:'villager',ids:[town.id]})
    }
    if(game.tick===260)order(1,{type:'resign'})
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
  }
  assert.equal(game.winner,0)
  return data
}

for(const profile of ['EE','AoC'])test(profile+' independent replay cursors preserve historical visibility and the finished save',async t=>{
  const server=await setup(t)
  const data=fixture(profile)
  saveMatch(server.file,data)
  const a=await server.connect(),b=await server.connect()
  const saved=await server.snapshot()
  const final=await a.read('state',s=>s.online.length===2)
  const resigned=await b.read('state')
  const {game,fog}=data.replay.initial
  const start=game.tick,end=data.game.tick
  assert.equal(final.game.winner,0)
  for(const [seat,client] of [a,b].entries()){
    const frame=await client.play('start')
    // The losing seat sees the whole map after resigning, but not at the
    // beginning. A strict packet comparison also excludes tokens and logs.
    assert.deepEqual(frame,{type:'playback',start,end,speed:0,game:playerView(game,seat,fog[seat])})
    assert.ok(!frame.game.entities.some(e=>e.owner===1-seat))
  }
  const queued=await a.play('seek',{tick:100})
  assert.equal(queued.game.tick,100)
  assert.equal(queued.game.players[0].food,game.players[0].food-50)
  assert.equal(queued.game.entities.find(e=>e.type==='town').queue[0].kind,'villager')
  const later=await a.play('seek',{tick:220})
  assert.equal(later.game.entities.filter(e=>e.type==='villager').length,5)
  // Revisit a cached segment, then rewind before the first cache entry.
  assert.equal((await a.play('seek',{tick:200})).game.tick,200)
  assert.deepEqual(await a.play('seek',{tick:220}),later)
  assert.deepEqual(await a.play('seek',{tick:100}),queued)
  await a.play('play',{speed:4})
  const moving=await a.read('playback',p=>p.game.tick>100)
  assert.equal(moving.speed,4)
  a.send({type:'playback',action:'pause'})
  const paused=await a.read('playback',p=>p.speed===0)
  assert.ok(paused.game.tick>=moving.game.tick&&paused.game.tick<end)
  assert.equal((await b.play('pause')).game.tick,start)
  await b.play('seek',{tick:end-2})
  await b.play('play',{speed:1})
  const finish=await b.read('playback',p=>p.game.tick===end)
  assert.equal(finish.speed,0)
  assert.equal(finish.game.winner,0)
  assert.deepEqual(await a.play('pause'),paused)
  assert.deepEqual(await b.play('stop'),resigned)
  a.send({type:'command',seq:1,cmd:{type:'resign'}})
  assert.equal((await a.read('error')).message,'playback')
  assert.deepEqual(await a.play('stop'),final)
  await server.stop()
  assert.equal(await server.snapshot(),saved)
})

test('a failing checkpoint never yields an unverified historical frame',async t=>{
  const server=await setup(t)
  const data=fixture('EE')
  data.replay.checks[0].hash='invalid'
  saveMatch(server.file,data)
  const a=await server.connect()
  const saved=await server.snapshot()
  const first=await a.play('start')
  // Verification may run eagerly at start or on reaching the first check.
  const refused=first.error?first:await a.play('seek',{tick:data.replay.checks[0].tick})
  assert.deepEqual(refused,{type:'playback',error:true})
  await server.stop()
  assert.equal(await server.snapshot(),saved)
})

test('invalid playback controls end only that session and restore the authoritative final state',async t=>{
  const server=await setup(t)
  const data=fixture('EE')
  saveMatch(server.file,data)
  const a=await server.connect()
  const final=await a.read('state')
  const invalid=[
    ['seek',{tick:data.replay.initial.game.tick-1}],
    ['seek',{tick:data.game.tick+1}],
    ['seek',{tick:90.5}],
    ['seek',{tick:'90'}],
    ['play',{speed:0}],
    ['play',{speed:8}],
    ['play',{speed:'1'}],
    ['unknown',{}]
  ]
  for(const [action,options] of invalid){
    const first=await a.play('start')
    assert.equal(first.game.tick,data.replay.initial.game.tick)
    assert.deepEqual(await a.play(action,options),{type:'playback',error:true})
    assert.deepEqual(await a.read('state'),final)
  }
})

test('rapid seek, seek and play resumes from the latest requested tick',async t=>{
  const server=await setup(t)
  saveMatch(server.file,fixture('EE'))
  const a=await server.connect()
  await a.play('start')
  for(const tick of [245,130,220])a.send({type:'playback',action:'seek',tick})
  a.send({type:'playback',action:'play',speed:2})
  const playing=await a.read('playback',p=>p.speed===2)
  assert.equal(playing.game.tick,220)
  await a.play('stop')
})

test('a mismatched final state fails even if the replay checkpoints are correct',async t=>{
  const server=await setup(t)
  const data=fixture('AoC')
  data.game.players[0].gold++
  saveMatch(server.file,data)
  const a=await server.connect()
  await a.play('start')
  assert.deepEqual(await a.play('seek',{tick:data.game.tick}),{type:'playback',error:true})
})
