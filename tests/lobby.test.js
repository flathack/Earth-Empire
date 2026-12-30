import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { room, setup } from './helpers/lobby.js'
import { checksum, replay } from '../src/replay.js'

const ready = { type:'ready', ready:true }
const begin = { type:'start' }
const allReady = s => s.lobby?.ready.every(Boolean)
const team = team => ({ type:'team', team })

test('pregame freezes orders and ticks, resets consent, and restores team choices without readiness', async t => {
  const host = await setup(t)
  const a = await host.connect(), b = await host.connect()
  await a.reject({ type:'join', room, lobby:1 })
  await a.reject({ type:'join', room, lobby:true, solo:true })
  const first = await a.join({ count:3, lobby:true })
  // Let at least one 100 ms server tick elapse before inspecting the room.
  await delay(150)
  const second = await b.join()
  const initial = await a.state(s => s.online.length === 2)
  assert.deepEqual(initial.lobby.teams, [0,1,2])
  assert.deepEqual(initial.lobby.ready, [false,false,false])
  const town = initial.game.entities.find(e => e.owner === 0 && e.type === 'town')
  for (const msg of [
    team(-1), team(3), team(0.5), team('1'),
    { type:'ready', ready:1 }, { type:'chat', text:'premature' },
    { type:'command', seq:1, cmd:{ type:'train', ids:[town.id], kind:'villager' } },
    { type:'command', seq:2, cmd:{ type:'resign' } },
  ]) await a.reject(msg)
  a.send(ready)
  b.send(ready)
  const waiting = await a.state(s => s.lobby?.ready[0] && s.lobby.ready[1])
  assert.equal(waiting.game.tick, 0)
  assert.equal(waiting.game.players[0].food, initial.game.players[0].food)
  await a.reject(begin)
  await b.reject(team(0))
  b.send({ type:'ready', ready:false })
  b.send(team(0))
  const changed = await a.state(s => s.lobby?.teams[1] === 0)
  assert.deepEqual(changed.lobby.ready, [false,false,false])
  b.send(ready)
  await a.state(s => s.lobby?.teams[1] === 0 && s.lobby.ready[1])
  await b.close()
  const offline = await a.state(s => s.online.length === 1 && s.lobby?.teams[1] === 0)
  assert.deepEqual(offline.lobby.ready, [false,false,false])
  a.send(ready)
  await a.state(s => s.lobby?.ready[0] && s.online.length === 1)
  await host.stop()
  await host.start()
  const back = await host.connect(), other = await host.connect(), last = await host.connect()
  assert.equal((await back.join({ token:first.token })).player, 0)
  assert.equal((await other.join({ token:second.token })).player, 1)
  assert.equal((await last.join()).player, 2)
  const restored = await back.state(s => s.online.length === 3)
  assert.equal(restored.game.tick, 0)
  assert.deepEqual(restored.lobby.teams, [0,0,2])
  assert.deepEqual(restored.lobby.ready, [false,false,false])
  last.send(team(0))
  await last.state(s => s.lobby?.teams.every(n => n === 0))
  await last.reject(ready)
  last.send(team(2))
  await last.state(s => s.lobby?.teams[2] === 2)
  for (const client of [back,other,last]) client.send(ready)
  const unanimous = await back.state(allReady)
  assert.equal(unanimous.game.tick, 0)
  await other.reject({ ...begin, player:0 })
  back.send(begin)
  const started = await back.state(s => s.game.tick > 0)
  assert.ok(!('lobby' in started))
  assert.deepEqual(started.game.teams, [0,0,2])
  await back.reject(team(1))
  await back.reject(ready)
  await back.reject(begin)
  last.send({ type:'command', seq:1, cmd:{ type:'resign' } })
  const result = await back.state(s => s.game.winner !== null)
  assert.equal(result.game.teams[result.game.winner], 0)
  await host.stop()
  const saved = JSON.parse(await host.snapshot())
  assert.deepEqual(saved.replay.orders.map(order => order.cmd.type), ['resign'])
  assert.equal(checksum(replay(saved.replay, saved.game.tick)), checksum(saved.game))
})

test('eight seats start together and route team messages privately across reconnect and restart', async t => {
  const host = await setup(t)
  const seats = [], tokens = []
  for (let i=0; i<8; i++) {
    const client = await host.connect()
    const welcome = await client.join(i === 0 ? { count:8, lobby:true } : {})
    assert.equal(welcome.player, i)
    seats.push(client)
    tokens.push(welcome.token)
  }
  const extra = await host.connect()
  await extra.reject({ type:'join', room })
  const expected = [0,1,0,1,0,1,0,1]
  const [a,b,c] = seats
  for (let i=2; i<8; i++) seats[i].send(team(expected[i]))
  await a.state(s => s.lobby?.teams.every((n,i) => n === expected[i]))
  const publicText = 'Treffen am großen Fluss'
  await c.reject({ type:'lobby-chat', text:' ' })
  c.send({ type:'lobby-chat', text:publicText, player:0 })
  for (const seat of seats) assert.deepEqual(await seat.lobbyChat(), { type:'lobby-chat', player:2, text:publicText })
  for (const seat of seats) seat.send(ready)
  await a.state(allReady)
  a.send(begin)
  await Promise.all(seats.map(async (seat, i) => {
    const state = await seat.state(s => !('lobby' in s))
    assert.equal(state.game.tick, 0)
    assert.deepEqual(state.game.teams, expected)
    assert.deepEqual(state.online, [0,1,2,3,4,5,6,7])
    assert.deepEqual(state.game.players.map(Boolean), expected.map((_,j) => j === i))
    // The river separates the two groups. Each seat can see all four
    // friendly towns, but only its own production queue.
    const towns = state.game.entities.filter(e => e.type === 'town')
    assert.deepEqual(towns.map(e => e.owner).sort(), [i%2, i%2+2, i%2+4, i%2+6])
    for (const town of towns) assert.equal('queue' in town, town.owner === i)
  }))
  await c.reject({ type:'lobby-chat', text:'already started' })
  for (const text of ['', '  ', 'a'.repeat(241), 17, 'bad\nline', 'abc\u202edef']) await a.reject({ type:'chat', text })
  const text = '🛶' + 'Nur auf der Nordseite '.padEnd(239, '!')
  a.send({ type:'chat', text, player:1, team:1 })
  for (const i of [0,2,4,6]) assert.deepEqual(await seats[i].chat(), { type:'chat', player:0, text })
  // A second message serves as a per-socket ordering barrier. Any leaked
  // message from team 0 would be delivered before the team 1 message.
  b.send({ type:'chat', text:'South' })
  for (const i of [1,3,5,7]) assert.deepEqual(await seats[i].chat(), { type:'chat', player:1, text:'South' })
  await c.close()
  await a.state(s => s.game.tick > 0 && !s.online.includes(2))
  assert.equal((await extra.join({ token:tokens[2] })).player, 2)
  a.send({ type:'chat', text:'Zurück' })
  assert.equal((await extra.chat()).text, 'Zurück')
  assert.equal((await a.chat()).text, 'Zurück')
  await host.stop()
  const snapshot = await host.snapshot()
  assert.ok(!snapshot.includes(publicText))
  assert.ok(!snapshot.includes(text))
  assert.ok(!snapshot.includes('Zurück'))
  const saved = JSON.parse(snapshot)
  assert.deepEqual(saved.replay.orders, [])
  await host.start()
  const restored = await host.connect()
  await restored.join({ token:tokens[2], lobby:true })
  const state = await restored.state()
  assert.ok(!('lobby' in state))
  assert.deepEqual(state.game.teams, expected)
  assert.ok(state.game.tick >= saved.game.tick)
  assert.deepEqual(state.game.players[2], saved.game.players[2])
  assert.deepEqual(state.game.entities.filter(e => e.owner === 2), saved.game.entities.filter(e => e.owner === 2))
  restored.send({ type:'chat', text:'Neustart' })
  assert.equal((await restored.chat()).text, 'Neustart')
})

test('replacing a ready connection requires a fresh vote and preserves the other votes', async t => {
  const host = await setup(t)
  const a = await host.connect(), b = await host.connect(), c = await host.connect()
  const { token } = await a.join({ lobby:true, count:3 })
  await b.join()
  await c.join()
  a.send(ready)
  b.send(ready)
  await c.state(s => s.lobby?.ready[0] && s.lobby.ready[1])
  const replacement = await host.connect()
  await replacement.join({ token })
  const waiting = await replacement.state()
  assert.deepEqual(waiting.lobby.ready, [false,true,false])
  c.send(ready)
  await replacement.state(s => s.lobby?.ready[2])
  await replacement.reject(begin)
  replacement.send(ready)
  await replacement.state(allReady)
  replacement.send(begin)
  const { game } = await replacement.state(s => s.game.tick > 0)
  const town = game.entities.find(e => e.owner === 0 && e.type === 'town')
  const order = { type:'command', seq:3, cmd:{ type:'train', ids:[town.id], kind:'villager' } }
  replacement.send(order)
  await replacement.reject(order)
  await replacement.reject({ ...order, seq:2 })
  const updated = await replacement.state(s => s.game.players[0].food < game.players[0].food)
  assert.equal(updated.game.players[0].food, game.players[0].food - 50)
})

test('resigned opponents can observe and chat together without leaking private orders or talking to active seats', async t => {
  const host = await setup(t)
  const seats = []
  for (let i=0; i<4; i++) {
    const client = await host.connect()
    await client.join({ lobby:true, count:4 })
    seats.push(client)
  }
  const [a,b,c,d] = seats
  c.send(team(0))
  d.send(team(1))
  await a.state(s => s.lobby?.teams[2] === 0 && s.lobby.teams[3] === 1)
  for (const seat of seats) seat.send(ready)
  await a.state(allReady)
  a.send(begin)
  const initial = await b.state(s => s.game.tick > 0)
  const town = initial.game.entities.find(e => e.owner === 1 && e.type === 'town')
  b.send({ type:'command', seq:1, cmd:{ type:'train', ids:[town.id], kind:'villager' } })
  await b.state(s => s.game.entities.some(e => e.id === town.id && e.queue.length))
  const resign = { type:'command', seq:1, cmd:{ type:'resign' } }
  c.send(resign)
  d.send(resign)
  const observers = await Promise.all([c,d].map(async (client, i) => {
    const index = i+2
    const { game } = await client.state(s => s.game.players[index].resigned)
    assert.equal(game.winner, null)
    assert.equal(game.vision, '2'.repeat(10000))
    assert.ok(game.entities.some(e => e.id === town.id))
    assert.deepEqual(game.players.map(Boolean), seats.map((_,j) => j === index))
    for (const entity of game.entities.filter(e => e.owner === 0 || e.owner === 1)) {
      for (const field of ['queue','rally','order','load','resource']) assert.ok(!(field in entity))
    }
    await client.reject({ type:'lobby-chat', text:'public' })
    return game.tick
  }))
  const active = await a.state(s => s.game.tick > Math.max(...observers))
  assert.ok(!active.game.entities.some(e => e.id === town.id))
  assert.ok(active.game.vision.includes('0'))

  // Send in order and await each echo. A misrouted packet would precede the
  // next expected message on the recipient's socket.
  c.send({ type:'chat', text:'Spectator', team:0 })
  for (const seat of [c,d]) assert.deepEqual(await seat.chat(), { type:'chat', player:2, text:'Spectator' })
  for (const [i,seat] of [a,b].entries()) {
    seat.send({ type:'chat', text:'Active' })
    assert.deepEqual(await seat.chat(), { type:'chat', player:i, text:'Active' })
  }
  d.send({ type:'chat', text:'Reply' })
  for (const seat of [c,d]) assert.deepEqual(await seat.chat(), { type:'chat', player:3, text:'Reply' })
})

test('late commands never debit a reconnected seat or expose the other army',async t=>{
  const host=await setup(t)
  const owner=await host.connect(),opponent=await host.connect()
  const {token}=await owner.join()
  await opponent.join()
  const initial=await owner.state()
  const town=initial.game.entities.find(e=>e.type==='town'&&e.owner===0)
  const enemy=(await opponent.state()).game
  assert.equal(enemy.players[0],null)
  assert.ok(!enemy.entities.some(e=>e.owner===0))
  const soldier=enemy.entities.find(e=>e.type==='soldier'&&e.owner===1)
  await opponent.reject({type:'command',seq:1,cmd:{type:'attack',ids:[soldier.id],target:town.id}})
  const train={type:'command',seq:1,cmd:{type:'train',ids:[town.id],kind:'villager'}}
  for(const delta of [20,40,52])await owner.state(s=>s.game.tick>=initial.game.tick+delta)
  await owner.reject({...train,tick:initial.game.tick})
  await owner.reject({...train,player:1})
  owner.send(train)
  const paid=await owner.state(s=>s.game.players[0].food<initial.game.players[0].food)
  const back=await host.connect()
  const replaced=owner.closed()
  const welcome=await back.join({token})
  assert.equal(await replaced,4001)
  assert.equal(welcome.lastSeq,1)
  const {game}=await back.state()
  assert.equal(game.players[0].food,paid.game.players[0].food)
  assert.equal(game.players[1],null)
  assert.ok(!game.entities.some(e=>e.owner===1))
  assert.equal(game.entities.find(e=>e.id===town.id).queue.length,1)
  await back.reject(train)
  await host.stop()
  const saved=JSON.parse(await host.snapshot())
  assert.deepEqual(saved.replay.orders.map(o=>o.seq),[1])
  assert.deepEqual(saved.game.players[0],game.players[0])
  assert.deepEqual(saved.game.entities.filter(e=>e.owner===0).map(e=>e.id),
                   game.entities.filter(e=>e.owner===0).map(e=>e.id))
})

test('private flares use authenticated active teammates and never enter orders or vision',async t=>{
  const host=await setup(t)
  const seats=[],tokens=[]
  const marker={type:'flare',version:1,x:-47.275,z:49.875}
  for(let i=0;i<5;i++){
    const seat=await host.connect()
    const {token}=await seat.join({lobby:true,count:5,observe:i===4})
    seats.push(seat)
    tokens.push(token)
  }
  const [a,b,c,d,observer]=seats
  await a.reject(marker)
  b.send(team(0))
  d.send(team(0))
  await a.state(s=>s.lobby?.teams[1]===0&&s.lobby.teams[3]===0)
  for(const seat of seats)seat.send(ready)
  await a.state(allReady)
  a.send(begin)
  await a.state(s=>s.game.tick>0)
  d.send({type:'command',seq:1,cmd:{type:'resign'}})
  const resignation=await d.state(s=>s.game.players[3].resigned)
  for(const seat of [observer,c,d])await seat.reject(marker)
  for(const patch of [{x:50.001},{z:-51},{version:2},{x:null},{x:'0'},{player:2},{recipients:[2]}])
    await a.reject({...marker,...patch})
  // B can still have frames queued from before D resigned. The next
  // simulation step removes D's units and their shared vision.
  const {game}=await b.state(s=>s.game.tick>resignation.game.tick)
  a.send(marker)
  for(const seat of [a,b])assert.deepEqual(await seat.flare(),{...marker,player:0})
  await a.reject(marker)
  const later=await b.state(s=>s.game.tick>game.tick)
  assert.equal(later.game.vision,game.vision)
  for(const seat of [c,d,observer]){
    await seat.state(s=>s.game.tick>later.game.tick)
    assert.equal(seat.pendingFlares(),0)
  }
  await b.close()
  await a.state(s=>s.online.length===4)
  const back=await host.connect()
  await back.join({token:tokens[1]})
  await back.state(s=>s.game.tick>later.game.tick+21)
  assert.equal(back.pendingFlares(),0)
  a.send(marker)
  assert.deepEqual(await back.flare(),{...marker,player:0})
  await a.close()
  await back.state(s=>s.online.length===4)
  await back.reject(marker)
  await host.stop()
  const saved=JSON.parse(await host.snapshot())
  assert.deepEqual(saved.replay.orders.map(o=>o.cmd.type),['resign'])
  assert.ok(!JSON.stringify(saved).includes('"flare"'))
})
