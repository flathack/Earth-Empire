import test from 'node:test'
import assert from 'node:assert/strict'
import { once, on } from 'node:events'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import { createMatchServer } from '../src/server.js'
import { checkSave,IncompatibleSave } from '../src/saves.js'
import { createGame, step } from '../src/sim.js'
import { mapShapeOf } from '../web/epochs.js'
import { replay, checksum } from '../src/replay.js'

const options = { profile:'AoC', startEpoch:12, endEpoch:15, stock:'deathmatch' }
const defaults = { profile:'EE', startEpoch:3, endEpoch:14, stock:'river' }

async function fixture(t) {
  const saveDir = await mkdtemp(join(tmpdir(), 'earth-settings-'))
  let server
  async function start() {
    server = await createMatchServer({ saveDir })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
  }
  t.after(async () => {
    await server?.shutdown()
    await rm(saveDir, { recursive:true, force:true })
  })
  await start()
  async function enter(room, fields = {}) {
    const ws = new WebSocket('ws://127.0.0.1:' + server.address().port + '/ws')
    await once(ws, 'open')
    const messages = on(ws, 'message', { signal:AbortSignal.timeout(3000) })
    ws.send(JSON.stringify({ type:'join', room, ...fields }))
    let welcome
    for await (const [raw] of messages) {
      const msg = JSON.parse(raw)
      if (msg.type === 'error') {
        ws.close()
        return { error:msg.message }
      }
      if (msg.type === 'welcome') welcome = msg
      if (msg.type === 'state') return { ...welcome, game:msg.game }
    }
  }
  async function restart() {
    await server.shutdown()
    await start()
  }
  return { saveDir, enter, restart }
}

test('invalid creation options never claim a slot or write a save, legacy join uses defaults', async t => {
  const { saveDir, enter } = await fixture(t)
  for (const settings of [
    null, [], 'invalid', { difficulty:null }, { difficulty:['easy'] }, { difficulty:2 }, { difficulty:'expert' }, { profile:'unknown' }, { stock:'unlimited' },
    { startEpoch:0 }, { startEpoch:3.5 }, { startEpoch:9, endEpoch:8 },
    { startEpoch:'3' }, { endEpoch:6.25 }, { endEpoch:'14' },
    { profile:'EE', endEpoch:15 }, { profile:'AoC', endEpoch:16 },
  ]) {
    const response = await enter('river', { settings })
    assert.equal(response.error, 'Ungültige Partieoptionen', JSON.stringify(settings))
  }
  assert.deepEqual(await readdir(saveDir), [])
  const { game, player } = await enter('river')
  assert.equal(player, 0)
  assert.deepEqual(game.settings, defaults)
  const expansion = await enter('expansion', { settings:{ profile:'AoC' } })
  assert.deepEqual(expansion.game.settings, { ...defaults, profile:'AoC', endEpoch:15 })
})

for(const config of [options,{...options,mapType:'plains',seed:0}])test('creator options survive join, reconnect and disk reload on '+(config.mapType||'river'), async t => {
  const options=config
  const { saveDir, enter, restart } = await fixture(t)
  const host = await enter('stars', { settings:options })
  assert.deepEqual(host.game.settings, options)
  const { epoch, food, wood, stone, gold, iron } = host.game.players[host.player]
  assert.equal(epoch, options.startEpoch)
  assert.deepEqual([food, wood, stone, gold, iron], [15000, 15000, 5000, 10000, 10000])
  const guest = await enter('stars', { settings:defaults })
  assert.equal(guest.player, 1)
  assert.deepEqual(guest.game.settings, options)
  assert.equal(guest.game.players[1].epoch, options.startEpoch)
  assert.equal(guest.game.players[0], null)
  const live = await enter('stars', { token:host.token, settings:{ endEpoch:99 } })
  assert.equal(live.player, 0)
  assert.deepEqual(live.game.settings, options)
  await restart()
  const saved = JSON.parse(await readFile(join(saveDir, 'stars.json'), 'utf8'))
  assert.deepEqual(saved.game.settings, options)
  assert.deepEqual(saved.replay.initial.game.settings, options)
  if(options.mapType){
    assert.equal(saved.game.mapGenerator.version,1)
    assert.deepEqual(saved.game.mapGenerator,saved.replay.initial.game.mapGenerator)
  }
  const restored = await enter('stars', { token:guest.token, settings:null })
  assert.equal(restored.player, 1)
  assert.deepEqual(restored.game.settings, options)
})

test('legacy save without settings projects the original Copper to Bronze range', async t => {
  const { saveDir, enter } = await fixture(t)
  const game = createGame(2)
  delete game.settings
  delete game.aviation
  delete game.submarines // Pre-settings games cannot have a naval yard revision.
  for(let i=0;i<20;i++)step(game)
  assert.equal(game.tick,20)
  assert.equal(game.winner,null)
  assert.equal(game.wonderClocks,undefined)
  await writeFile(join(saveDir, 'legacy.json'), JSON.stringify({ version:1, seats:[null,null], game }))
  const match = await enter('legacy', { settings:options })
  assert.deepEqual(match.game.settings, { ...defaults, endEpoch:4 })
  assert.equal(match.game.heroes,undefined)
  assert.equal(match.game.aviation,undefined)
  assert.equal(match.game.submarines,undefined)
})

test('solo difficulty and AI controller survive restart, conflicting options and replay verification',async t=>{
  const {enter,saveDir,restart}=await fixture(t)
  const settings={...options,difficulty:'hard'}
  const first=await enter('challenge',{solo:true,settings})
  assert.deepEqual(first.game.roles,['human','computer'])
  await restart()
  const restored=await enter('challenge',{solo:true,settings:{difficulty:'easy'},token:first.token})
  assert.deepEqual(restored.game.settings,settings)
  const data=JSON.parse(await readFile(join(saveDir,'challenge.json'),'utf8'))
  checkSave(data)
  assert.deepEqual(data.replay.initial.game.roles,['human','computer'])
  assert.deepEqual(data.replay.initial.game.settings,settings)
  data.game.roles.reverse()
  assert.throws(()=>checkSave(data),IncompatibleSave)
  data.game.roles.reverse()
  data.game.settings.difficulty='medium'
  assert.throws(()=>checkSave(data),IncompatibleSave)
})

test('revealed terrain preserves hidden enemy contacts across joins and server reload',async t=>{
  const {enter,restart,saveDir}=await fixture(t)
  for(const revealMap of [1,'true',null,{}])
    assert.equal((await enter('survey',{settings:{revealMap}})).error,'Ungültige Partieoptionen')
  const host=await enter('survey',{settings:{revealMap:true}})
  const guest=await enter('survey',{settings:{revealMap:false}})
  await restart()
  const restored=await enter('survey',{token:host.token})
  for(const {game,player} of [host,guest,restored]){
    assert.equal(game.settings.revealMap,true)
    assert.ok(!game.vision.includes('0'))
    assert.ok(game.vision.includes('1')&&game.vision.includes('2'))
    assert.ok(!game.entities.some(e=>e.owner===1-player))
  }
  const save=JSON.parse(await readFile(join(saveDir,'survey.json'),'utf8'))
  assert.ok(save.fog[0].vision.includes('0'))
  assert.equal(save.replay.initial.game.settings.revealMap,true)
  const hidden=await enter('normal',{settings:{revealMap:false}})
  assert.deepEqual(hidden.game.settings,defaults)
  assert.ok(hidden.game.vision.includes('0'))
})

test('versioned mapShape validates rectangle, gates unplayable globe, preserves legacy saves and verifies replay',async t=>{
  const {enter,restart,saveDir}=await fixture(t)
  const generated={profile:'AoC',startEpoch:3,endEpoch:15,stock:'river',mapType:'generated',terrainKind:1,mapSize:2,seed:42,mapPlayers:2}
  for(const bad of [
    {...generated,mapShape:'globe'},
    {...generated,mapShape:'hex'},
    {...generated,mapShape:''},
    {...generated,mapShape:1},
    {...generated,mapShape:null},
    {mapShape:'globe'},
    {mapType:'plains',seed:1,mapShape:'globe'},
  ]){
    const reply=await enter('shape-bad',{settings:bad})
    assert.equal(reply.error,'Ungültige Partieoptionen',JSON.stringify(bad))
  }
  assert.deepEqual(await readdir(saveDir),[])

  const host=await enter('shape-rect',{settings:{...generated,mapShape:'rectangle'}})
  assert.equal(host.game.settings.mapShape,'rectangle')
  assert.equal(host.game.mapShapeVersion,1)
  assert.equal(mapShapeOf(host.game.settings),'rectangle')
  const guest=await enter('shape-rect',{settings:{...generated,mapShape:'globe'}})
  assert.equal(guest.player,1)
  assert.equal(guest.game.settings.mapShape,'rectangle')
  assert.equal(guest.game.mapShapeVersion,1)
  await restart()
  const saved=JSON.parse(await readFile(join(saveDir,'shape-rect.json'),'utf8'))
  checkSave(saved)
  assert.equal(saved.game.mapShapeVersion,1)
  assert.equal(saved.replay.initial.game.mapShapeVersion,1)
  assert.equal(saved.format.components.mapShapeVersion,1)
  assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(saved.game))

  // Tampering with shape metadata or version is rejected.
  for(const mutate of [
    d=>{delete d.game.mapShapeVersion},
    d=>{d.game.mapShapeVersion=2;d.replay.initial.game.mapShapeVersion=2},
    d=>{d.game.settings.mapShape='globe';d.replay.initial.game.settings.mapShape='globe'},
    d=>{delete d.game.settings.mapShape},
  ]){
    const broken=structuredClone(saved)
    mutate(broken)
    assert.throws(()=>checkSave(broken),IncompatibleSave)
  }

  // Legacy generated match without mapShape loads cleanly as rectangular.
  const legacy=await enter('shape-legacy',{settings:generated})
  assert.equal(legacy.game.settings.mapShape,undefined)
  assert.equal(legacy.game.mapShapeVersion,undefined)
  assert.equal(mapShapeOf(legacy.game.settings),'rectangle')
  const legacyDisk=JSON.parse(await readFile(join(saveDir,'shape-legacy.json'),'utf8'))
  checkSave(legacyDisk)
  assert.ok(!('mapShapeVersion' in legacyDisk.format.components))
})
