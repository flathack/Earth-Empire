// node tools/bench-workforce.mjs build/ai/workforce-after.json
// Run the same script in each checkout. Compare runs by profile, difficulty
// and swapped, and require matching initialHash before comparing results.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { configure } from '../src/lobby.js'
import { runComputers } from '../src/computers.js'
import { command, costs, createGame, step } from '../src/sim.js'
import { updateVision } from '../src/visibility.js'
import { checkpoint, checksum, recordFrom, replay } from '../src/replay.js'
import { checkSave } from '../src/saves.js'

const file = process.argv[2] ?? 'build/ai/workforce-after.json'
// Optional second file supplies complete tick-zero games, never their orders.
// This also lets a new generator replay a comparison from an older release.
const baseline = process.argv[3] && JSON.parse(await readFile(process.argv[3],'utf8'))
const seats = [1,3], limit = 9000, earlyTick = 1200, interval = 600
const resources = ['food','wood','stone','gold','iron']
const yields = {berries:'food',farm:'food',tree:'wood',stone:'stone',gold:'gold',iron:'iron'}
const position = ({x,z}) => ({x,z})
const stock = p => Object.fromEntries(resources.map(key => [key,p[key]]))
const add = (counts,key) => { counts[key] = (counts[key] ?? 0)+1 }

function swapStarts(game) {
  // Keep owner IDs, entity IDs and iteration order unchanged. Move every
  // starting building and unit together, including the orientations of the
  // two layouts. Never move or renumber a neutral resource.
  const [a,b] = seats.map(seat => game.entities.filter(e => e.owner === seat))
  assert.equal(a.length,b.length)
  for (const [i,e] of a.entries()) {
    assert.equal(e.type,b[i].type)
    assert.equal(e.unit,b[i].unit)
    const here = position(e)
    Object.assign(e,position(b[i]))
    Object.assign(b[i],here)
  }
}

function launch(profile,difficulty,swapped) {
  const game = createGame(4,{profile,difficulty,stock:'river',startEpoch:3})
  if (swapped) swapStarts(game)
  const room = {
    data:{game,version:1,seats:['host',null,'guest',null],lobby:[0,1,2,3],
      roles:['observer','computer','observer','computer']},
    clients:new Map([0,2].map(i => [i,{readyState:1}])),ready:[true,false,true,false],
  }
  // Start after swapping so initial exploration and replay both reflect the
  // new positions. Neither AI sees the other player's private state.
  assert.equal(configure(room,0,{type:'start'},()=>true),undefined)
  if (baseline) {
    const source = baseline.runs.find(r => r.profile===profile && r.difficulty===difficulty && r.swapped===swapped)
    const game = structuredClone(source.initialGame)
    assert.equal(game.tick,0)
    assert.equal(checksum(game),source.initialHash)
    const fog = updateVision(game)
    Object.assign(room.data,{game,fog,replay:recordFrom(game,fog)})
  }
  checkSave(room.data)
  return room.data
}

function counters() {
  const spending = Object.fromEntries(['initial','replacement','upgrade','research','advance'].map(key =>
    [key,{orders:0,...Object.fromEntries(resources.map(k => [k,0]))}]))
  return {deliveries:0,zeroFoodTicks:0,lowFoodTicks:0,siteTicks:0,queues:{},workerTicks:{},spending,losses:0}
}

function worker(side,id) {
  return side.workers[id] ??= {ticks:0,idleTicks:0,gatherOrders:0,loadedGatherOrders:0}
}

// Measure actual deductions around each accepted enqueue, before deliveries
// or any other order in the same tick. One loss funds at most one replacement
// classification, even if several barracks recruit simultaneously.
function purchase(game,side,cmd) {
  const {seat} = side
  const soldier = cmd.type === 'train' && cmd.kind !== 'villager'
  if (!soldier && !['upgrade','research','advance'].includes(cmd.type))
    return command(game,seat,cmd)
  const p = game.players[seat]
  const before = stock(p)
  const error = command(game,seat,cmd)
  if (error) return error
  const kind = soldier ? (side.unreplaced ? 'replacement' : 'initial') : cmd.type
  if (kind === 'replacement') side.unreplaced--
  for (const totals of [side.total,side.window]) {
    const spent = totals.spending[kind]
    spent.orders++
    for (const k of resources) spent[k] += before[k]-p[k]
  }
  return error
}

function sample(data,sides) {
  const {game} = data
  const start = data.replay.orders.length
  runComputers(data,(game,seat,cmd) => purchase(game,sides.get(seat),cmd))
  const entities = new Map(game.entities.map(e => [e.id,e]))
  for (let i=start; i<data.replay.orders.length; i++) {
    const {cmd,player} = data.replay.orders[i]
    if (cmd.type !== 'gather') continue
    for (const id of cmd.ids) {
      const w = worker(sides.get(player),id)
      w.gatherOrders++
      if (entities.get(id).load > 0) w.loadedGatherOrders++
    }
  }
  for (const [seat,side] of sides) {
    const {food} = game.players[seat]
    for (const totals of [side.total,side.window]) {
      if (food === 0) totals.zeroFoodTicks++
      if (food < costs.villager.food) totals.lowFoodTicks++
    }
  }
  for (const e of entities.values()) {
    const side = sides.get(e.owner)
    if (!side || !e.hp) continue
    if (e.type === 'villager') {
      const w = worker(side,e.id)
      w.ticks++
      if (!e.order) w.idleTicks++
      const task = e.order?.type === 'gather'
        ? yields[entities.get(e.order.target)?.type] ?? e.resource ?? 'depleted'
        : e.order?.type ?? 'idle'
      add(side.total.workerTicks,task)
      add(side.window.workerTicks,task)
    } else if (e.buildLeft) {
      side.total.siteTicks++
      side.window.siteTicks++
    } else if (['town','capital','barracks','archery'].includes(e.type)) {
      for (const totals of [side.total,side.window]) {
        const queue = totals.queues[e.type] ??= {availableTicks:0,busyTicks:0,jobTicks:{}}
        queue.availableTicks++
        if (e.queue.length) {
          queue.busyTicks++
          add(queue.jobTicks,e.queue[0].kind)
        }
      }
    }
  }
}

function snapshot(side,game) {
  return structuredClone({tick:game.tick,...side.total,workers:side.workers,
    stock:stock(game.players[side.seat]),epochs:side.epochs})
}

function run(profile,difficulty,swapped) {
  const data = launch(profile,difficulty,swapped)
  const {game} = data
  const initialGame = structuredClone(game)
  const initialHash = checksum(initialGame)
  const sides = new Map(seats.map(seat => [seat,{
    seat,start:position(game.entities.find(e => e.owner === seat && e.type === 'town')),
    epochs:[{tick:0,epoch:game.players[seat].epoch}],total:counters(),
    window:counters(),windows:[],workers:{},unreplaced:0,
  }]))
  while (game.tick < limit && game.winner === null) {
    sample(data,sides)
    // Retain references through step(), which removes killed soldiers.
    // Counting headcount deltas would miss losses offset by new arrivals.
    const soldiers = game.entities.filter(e => e.type === 'soldier' && e.hp > 0)
    const carriers = game.entities.filter(e => e.type==='villager' && e.load>0 && e.order?.type==='gather')
    step(game)
    for (const worker of carriers) {
      if (worker.load!==0 || worker.order?.returning!==false) continue
      const side = sides.get(worker.owner)
      side.total.deliveries++
      side.window.deliveries++
    }
    for (const soldier of soldiers) {
      if (soldier.hp > 0) continue
      const side = sides.get(soldier.owner)
      side.unreplaced++
      side.total.losses++
      side.window.losses++
    }
    data.fog = updateVision(game,data.fog)
    checkpoint(data)
    for (const [seat,side] of sides) {
      const p = game.players[seat]
      if (side.epochs.at(-1).epoch !== p.epoch) side.epochs.push({tick:game.tick,epoch:p.epoch})
      if (game.tick === earlyTick) side.early = snapshot(side,game)
      if (game.tick % interval === 0 || game.winner !== null || game.tick === limit) {
        side.windows.push({tick:game.tick,...side.window,stock:stock(p)})
        side.window = counters()
      }
    }
  }
  const {tick,winner} = game
  const restored = JSON.parse(JSON.stringify(data))
  checkSave(restored)
  const replayHash = checksum(replay(restored.replay,tick))
  assert.equal(replayHash,checksum(game))
  const players = Array.from(sides.values(),side => {
    const end = snapshot(side,game)
    const {seat,start,windows} = side
    assert.equal(end.losses,end.spending.replacement.orders+side.unreplaced)
    for (const [kind,spent] of Object.entries(end.spending)) {
      for (const [key,value] of Object.entries(spent))
        assert.equal(value,windows.reduce((sum,w) => sum+w.spending[kind][key],0))
    }
    const workerTicks = Object.values(end.workers).reduce((n,w) => n+w.ticks,0)
    assert.equal(Object.values(end.workerTicks).reduce((n,v) => n+v,0),workerTicks)
    return {seat,start,early:side.early ?? end,end,windows}
  })
  return {profile,difficulty,swapped,initialGame,initialHash,orderHash:checksum(data.replay.orders),tick,winner,timedOut:winner===null,replayHash,players}
}

const report = {
  scenario:'river',tickRate:10,limit,earlyTick,interval,
  definitions:{
    swapped:'Exchange initial coordinates of paired buildings and units on seats 1 and 3, preserving IDs and resources.',
    early:'Cumulative through tick 1200 or victory if earlier. End is cumulative to victory or timeout.',
    windows:'Non-overlapping intervals ending at tick. Stock and epochs reflect completed steps. Activity sampled after accepted orders and before each step.',
    zeroFoodTicks:'No food in storage.',lowFoodTicks:'Food below the villager price of '+costs.villager.food+'.',
    spending:'Gross resource debits and order counts on accepted soldier training, unit upgrades, research and epoch advances. Each fallen soldier labels the next unmatched soldier order as replacement. Other soldier orders count as initial expansion. This measures purchases, including unfinished jobs, independently of troop type and AI intent.',
    deliveries:'Loaded gatherers whose load was deposited during a step, counted per trip, not per resource unit.',
    losses:'Soldiers killed during the sampled steps. Unmatched losses carry across windows.',
    queues:'Building ticks by completed production facility. Busy counts a nonempty queue once. Job ticks count only the first entry.',
    siteTicks:'Building ticks on unfinished sites including plans.',
    workerTicks:'Villager ticks by order or assigned resource, including travel and return.',
    workers:'Per ID, ticks alive and idle plus accepted gather orders, including the subset carrying cargo when assigned.',
    replayHash:'Final state hash reproduced from the recorded orders and verified against live simulation.',
  },
  runs:[],
}
for (const profile of ['EE','AoC']) {
  for (const difficulty of ['easy','medium','hard']) {
    const normal = run(profile,difficulty,false)
    const swapped = run(profile,difficulty,true)
    assert.notEqual(normal.initialHash,swapped.initialHash)
    assert.deepEqual(normal.players.map(p => p.start),swapped.players.map(p => p.start).reverse())
    for (const match of [normal,swapped]) {
      report.runs.push(match)
      console.log(profile,difficulty,match.swapped?'swapped':'normal',match.tick,match.winner??'timeout','replay OK')
    }
  }
}
await mkdir(dirname(file),{recursive:true})
await writeFile(file,JSON.stringify(report)+'\n')
