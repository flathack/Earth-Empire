import {orderSender} from './helpers/orders.js'
import {replay,checksum} from '../src/replay.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, symlink, readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import { createMatchServer } from '../src/server.js'

// Exercise networking and persistence independently of balance changes.
const simulation = {
  createGame: count => ({ tick: 0, players: Array(count).fill(0) }),
  step: game => game.tick++,
  command(game, player, cmd) {
    if (cmd.type !== 'score') return 'invalid'
    game.players[player]++
    return null
  },
}

async function setup(t, engine = simulation) {
  const dir = await mkdtemp(join(tmpdir(), 'earth-server-'))
  const saveDir = join(dir, 'saves'), webRoot = join(dir, 'web')
  await mkdir(webRoot)
  const servers = new Set()
  t.after(async () => {
    for (const server of servers) await server.shutdown()
    await rm(dir, { recursive: true, force: true })
  })
  async function start() {
    const server = await createMatchServer({ saveDir, webRoot, simulation: engine })
    servers.add(server)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const host = '127.0.0.1:' + server.address().port
    async function connect() {
      const ws = new WebSocket('ws://' + host + '/ws')
      await once(ws, 'open')
      return {
        extensions: ws.extensions,
        send: orderSender(ws),
        receive: (type, check = () => true) => new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('Timed out waiting for ' + type)), 2500)
          function handle(raw) {
            const msg = JSON.parse(raw)
            if (msg.type !== type || !check(msg)) return
            clearTimeout(timer)
            ws.off('message', handle)
            resolve(msg)
          }
          ws.on('message', handle)
        }),
      }
    }
    return { connect, url: 'http://' + host, stop: async () => {
      await server.shutdown()
      servers.delete(server)
    } }
  }
  return { start, dir, saveDir, webRoot }
}

test('two clients share authoritative ticks, reject duplicate commands and restore after restart', async t => {
  const { start, saveDir } = await setup(t)
  const first = await start()
  const a = await first.connect(), b = await first.connect(), c = await first.connect()
  assert.ok(a.extensions.includes('permessage-deflate'))
  const joinRoom = { type:'join', room:'river' }
  a.send(joinRoom)
  const welcome = await a.receive('welcome')
  assert.equal(welcome.player, 0)
  b.send(joinRoom)
  assert.equal((await b.receive('welcome')).player, 1)
  c.send(joinRoom)
  assert.match((await c.receive('error')).message, /voll/)
  c.send({ ...joinRoom, token:'wrong' })
  await c.receive('error')
  const cmd = { type:'command', seq:1, player:0, cmd:{ type:'score' } }
  a.send(cmd)
  a.send(cmd)
  await a.receive('error')
  const state = await a.receive('state', s => s.game.players[0] && s.game.tick > 0)
  assert.deepEqual(state.online, [0,1])
  assert.deepEqual(state.game.players, [1,null])
  await first.stop()
  const snapshot = await readFile(join(saveDir, 'river.json'), 'utf8')
  assert.ok(!snapshot.includes(welcome.token))
  const second = await start()
  const d = await second.connect()
  d.send({ ...joinRoom, token:welcome.token })
  assert.equal((await d.receive('welcome')).player, 0)
  const restored = await d.receive('state')
  assert.deepEqual(restored.game.players, [1,null])
  assert.ok(restored.game.tick >= state.game.tick)
})

test('WAV effects are served unmodified for GET and HEAD', async t => {
  const {start,webRoot} = await setup(t)
  const wave = await readFile(new URL('../web/effects/wood.wav',import.meta.url))
  await mkdir(join(webRoot,'effects'))
  await writeFile(join(webRoot,'effects','wood.wav'),wave)
  const {url} = await start()
  for (const method of ['GET','HEAD']) {
    const response = await fetch(url+'/effects/wood.wav',{method})
    assert.equal(response.status,200)
    assert.equal(response.headers.get('content-type'),'audio/wav')
    assert.equal(Number(response.headers.get('content-length')),wave.length)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),method==='HEAD'?Buffer.alloc(0):wave)
  }
  assert.equal((await fetch(url+'/effects/missing.wav')).status,404)
})

test('static assets, health and private files stay separated', async t => {
  const { start, dir, webRoot } = await setup(t)
  await writeFile(join(webRoot, 'index.html'), 'ready')
  await writeFile(join(dir, 'private.json'), '{}')
  await symlink(join(dir, 'private.json'), join(webRoot, 'leak.json'))
  const { url, connect } = await start()
  assert.equal(await (await fetch(url)).text(), 'ready')
  assert.ok((await (await fetch(url + '/health')).json()).ok)
  for (const path of ['/leak.json','/..%2fprivate.json','/src/server.js','/%ZZ']) {
    assert.equal((await fetch(url + path)).status, 404)
  }
  const client = await connect()
  for (const args of [{ room:'../x' },{ room:'river',count:9 }]) {
    client.send({type:'join',...args})
    await client.receive('error')
  }
})

test('rooms isolate state and support eight seats', async t => {
  const { start } = await setup(t)
  const { connect } = await start()
  for (let i=0; i<8; i++) {
    const c = await connect()
    c.send({ type:'join', room:'eight', count:8 })
    assert.equal((await c.receive('welcome')).player, i)
  }
  const other = await connect()
  other.send({ type:'join', room:'other' })
  assert.equal((await other.receive('welcome')).player, 0)
  assert.deepEqual((await other.receive('state')).online, [0])
})

test('river match rejects enemy orders and replicates a real training queue', async t => {
  const { start } = await setup(t, await import('../src/sim.js'))
  const { connect } = await start()
  const a = await connect(), b = await connect()
  a.send({ type:'join', room:'settlement' })
  const { game } = await a.receive('state')
  b.send({ type:'join', room:'settlement' })
  await b.receive('welcome')
  const town = game.entities.find(e => e.owner === 0 && e.type === 'town')
  const order = { type:'command', seq:1, cmd:{ type:'train', ids:[town.id], kind:'villager' } }
  b.send(order)
  assert.equal((await b.receive('error')).message, 'ownership')
  a.send(order)
  const updated = await a.receive('state', s => s.game.players[0].food < game.players[0].food)
  assert.equal(updated.game.entities.find(e => e.id === town.id).queue[0].kind, 'villager')
  const enemy = await b.receive('state')
  assert.equal(enemy.game.players[0], null)
  assert.equal(enemy.game.entities.some(e => e.owner === 0), false)
  const soldier = enemy.game.entities.find(e => e.type === 'soldier' && e.owner === 1)
  b.send({ type:'command', seq:2, cmd:{ type:'attack', ids:[soldier.id], target:town.id } })
  assert.equal((await b.receive('error')).message, 'target')
  assert.equal(enemy.game.vision.length, 10000)
})

test('remembered sights survive token reconnect and a server restart', async t => {
  const engine = {
    createGame: () => ({ tick:0, players:[{},{}], entities:[
      { owner:0, type:'soldier', id:1, hp:100, x:0, z:0 },
      { owner:1, type:'town', id:2, hp:100, x:5, z:0 },
    ] }),
    step(game) {
      game.tick++
      game.entities[0].x = -40
      game.entities[1].hp = 50
    },
    command: () => null,
  }
  const { start } = await setup(t, engine)
  const first = await start()
  const a = await first.connect()
  a.send({ type:'join', room:'fog' })
  const { token } = await a.receive('welcome')
  const observed = await a.receive('state', s => s.game.tick > 0)
  assert.equal(observed.game.entities[1].remembered, true)
  await first.stop()
  const second = await start()
  const b = await second.connect()
  b.send({ type:'join', room:'fog', token })
  const { game } = await b.receive('state')
  assert.equal(game.vision[5055], '1')
  assert.equal(game.entities[1].hp, 100)
  assert.equal(game.entities[1].remembered, true)
})

test('single-player reserves the computer seat and retains it across restart', async t => {
  const {start,saveDir}=await setup(t,await import('../src/sim.js'))
  const first=await start()
  const a=await first.connect()
  const request={type:'join',room:'solo',solo:true}
  a.send(request)
  const {token}=await a.receive('welcome')
  const b=await first.connect()
  b.send(request)
  assert.equal((await b.receive('error')).message,'Raum voll')
  const {game}=await a.receive('state',s=>s.game.tick>=2)
  const town=game.entities.find(e=>e.type==='town' && e.owner===0)
  a.send({type:'command',seq:1,cmd:{type:'train',kind:'villager',ids:[town.id]}})
  await a.receive('state',s=>s.game.players[0].food===1150)
  await first.stop()
  const data=JSON.parse(await readFile(join(saveDir,'solo.json'),'utf8'))
  assert.ok(data.replay.orders.some(o=>o.player===0 && o.seq===1))
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  assert.ok(data.game.entities.some(e=>e.owner===1 && (e.order||e.queue?.length)))
  const second=await start(), c=await second.connect()
  c.send({...request,token})
  assert.equal((await c.receive('welcome')).player,0)
})

test('incompatible profile is explained on join without overwriting the save',async t=>{
  const {start,saveDir}=await setup(t,await import('../src/sim.js'))
  const first=await start(),client=await first.connect()
  client.send({type:'join',room:'profile'})
  const {token}=await client.receive('welcome')
  await first.stop()
  const file=join(saveDir,'profile.json')
  const data=JSON.parse(await readFile(file,'utf8'))
  data.game.settings.profile='AoC'
  const original=JSON.stringify(data)
  await writeFile(file,original)
  const second=await start(),next=await second.connect()
  next.send({type:'join',room:'profile',token})
  assert.equal((await next.receive('error')).message,'Regelprofil passt nicht zum Spielstand')
  await second.stop()
  assert.equal(await readFile(file,'utf8'),original)
})

test('autosave follows room ticks and shutdown preserves the periodic copy',async t=>{
  const {start,saveDir}=await setup(t,{
    ...simulation,createGame:count=>({...simulation.createGame(count),tick:98})
  })
  const server=await start(),client=await server.connect()
  const file=join(saveDir,'timer.json')
  client.send({type:'join',room:'timer'})
  await client.receive('state',s=>s.game.tick>=101)
  await server.stop()
  assert.equal(JSON.parse(await readFile(file+'.auto-1','utf8')).game.tick,100)
  assert.ok(JSON.parse(await readFile(file,'utf8')).game.tick>=101)
})

test('tribute is authorized once, announced publicly without amounts and restored from the replay',async t=>{
  const {start,saveDir}=await setup(t,await import('../src/sim.js'))
  const server=await start()
  const a=await server.connect(),b=await server.connect(),c=await server.connect(),d=await server.connect()
  const joinRoom={type:'join',room:'tribute',count:4}
  a.send(joinRoom)
  const {token}=await a.receive('welcome')
  const gifts=[{to:1,wood:300,food:100},{to:2,food:100,gold:200,stone:100,iron:100}]
  const msg={type:'command',seq:1,cmd:{type:'tribute',gifts,from:2,fee:0}}
  a.send(msg)
  assert.equal((await a.receive('error')).message,'tribute')
  b.send(joinRoom)
  await b.receive('welcome')
  c.send(joinRoom)
  await c.receive('welcome')
  d.send(joinRoom)
  await d.receive('welcome')
  const state=await a.receive('state',s=>s.online.length===4)
  assert.deepEqual(state.game.eligibleRecipients,[1,2,3])
  const events=[a,b,c,d].map(client=>client.receive('tribute'))
  const duplicate=a.receive('error')
  a.send({...msg,seq:2})
  a.send({...msg,seq:2})
  for(const event of await Promise.all(events))
    assert.deepEqual(event,{type:'tribute',from:0,recipients:[1,2]})
  await duplicate
  const received=await b.receive('state',s=>s.game.players[1].wood===850)
  assert.equal(received.game.players[1].food,1300)
  assert.equal(received.game.players[0],null)
  const second=await c.receive('state',s=>s.game.players[2].gold===700)
  const {food,stone,iron}=second.game.players[2]
  assert.deepEqual([food,stone,iron],[1300,300,750])
  const third=await d.receive('state',s=>s.game.tick>=second.game.tick)
  assert.deepEqual(third.game.players.slice(0,3),[null,null,null])
  await server.stop()
  const data=JSON.parse(await readFile(join(saveDir,'tribute.json'),'utf8'))
  assert.deepEqual(data.replay.orders.map(o=>o.cmd),[{type:'tribute',gifts}])
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  const restored=await start()
  const again=await restored.connect()
  again.send({...joinRoom,token})
  const {game}=await again.receive('state')
  assert.equal(game.players[0].wood,130)
  const p=game.players[0]
  assert.deepEqual([p.food,p.stone,p.gold,p.iron],[920,60,220,510])
  assert.deepEqual(game.eligibleRecipients,[1,2,3])
})

test('command envelope binds seat, rules, observed tick and sequence across restart', async t => {
  const {start,saveDir}=await setup(t,{
    ...simulation,createGame:count=>({...simulation.createGame(count),tick:100})
  })
  const joinRoom={type:'join',room:'protocol'}
  const first=await start()
  const a=await first.connect()
  a.send(joinRoom)
  const {token,lastSeq,rules}=await a.receive('welcome')
  assert.equal(lastSeq,0)
  assert.equal(rules,'river-1')
  const order={type:'command',seq:1,cmd:{type:'score'}}
  for(const field of [{player:1},{player:undefined},{rules:'older'},{rules:undefined},
    {tick:0},{tick:1e6},{tick:100.5},{tick:undefined},{seq:0},{seq:1.5},{seq:Number.MAX_SAFE_INTEGER}]){
    a.send({...order,...field})
    await a.receive('error')
  }
  a.send(order)
  await a.receive('state',s=>s.game.players[0]===1)
  const b=await first.connect()
  b.send({...joinRoom,token})
  assert.equal((await b.receive('welcome')).lastSeq,1)
  b.send(order)
  await b.receive('error')
  await first.stop()
  const second=await start(), c=await second.connect()
  c.send({...joinRoom,token})
  assert.equal((await c.receive('welcome')).lastSeq,1)
  c.send(order)
  await c.receive('error')
  c.send({...order,seq:2})
  await c.receive('state',s=>s.game.players[0]===2)
  await second.stop()
  const {replay}=JSON.parse(await readFile(join(saveDir,'protocol.json')))
  assert.deepEqual(replay.orders.map(o=>[o.player,o.seq]),[[0,1],[0,2]])
})

test('only new reference rooms adopt brisk walking and a restart keeps the recorded stride', async t=>{
  const {start,saveDir}=await setup(t,await import('../src/sim.js'))
  const previous=process.env.EARTH_PACE
  t.after(()=>{
    if(previous===undefined)delete process.env.EARTH_PACE
    else process.env.EARTH_PACE=previous
  })
  const tokens=new Map()
  for(const [clock,rooms] of [
    ['normal',['oldwalk']],
    ['reference',['oldwalk','briskwalk']],
    ['normal',['oldwalk','briskwalk']]
  ]){
    process.env.EARTH_PACE=clock
    const server=await start()
    for(const room of rooms){
      const client=await server.connect()
      const join={type:'join',room,token:tokens.get(room),settings:{profile:'AoC',startEpoch:3}}
      client.send(join)
      const welcome=await client.receive('welcome')
      const initial=await client.receive('state')
      const brisk=room==='briskwalk'
      assert.equal(initial.game.footPace,brisk?2:undefined)
      if(!tokens.has(room)){
        tokens.set(room,welcome.token)
        const soldier=game=>game.entities.find(e=>e.id===8)
        const {x,z}=soldier(initial.game)
        client.send({type:'command',seq:1,cmd:{type:'move',ids:[8],x:47,z}})
        const moved=await client.receive('state',s=>soldier(s.game).x>x)
        assert.ok(Math.abs(soldier(moved.game).x-x-(brisk?1.0125:.45))<1e-10)
      }
    }
    await server.stop()
    for(const room of tokens.keys()){
      const data=JSON.parse(await readFile(join(saveDir,room+'.json'),'utf8'))
      assert.equal(data.format.components.footPace,room==='briskwalk'?2:undefined)
      assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
    }
  }
})
