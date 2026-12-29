// Run from the repository root with node tools/bench-difficulty.mjs.
// Use the same lobby launch, fog, command log and tick order as the server.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { configure } from '../src/lobby.js'
import { runComputers } from '../src/computers.js'
import { command, createGame, step } from '../src/sim.js'
import { updateVision } from '../src/visibility.js'
import { checkpoint, checksum, replay } from '../src/replay.js'
import { checkSave } from '../src/saves.js'
import { nearestDepot } from '../src/civic.js'
import { isDepot } from '../web/civic.js'

const limit = 9000, stallTicks = 600
const resources = ['food','wood','stone','gold','iron']
const stock = p => Object.fromEntries(resources.map(key => [key,p[key]]))
const bots = [1,3]
const folder = 'build/ai'

function launch(profile,difficulty) {
  const room = {
    data:{
      version:1, seats:['host',null,'guest',null],
      roles:['observer','computer','observer','computer'], lobby:[0,1,2,3],
      game:createGame(4,{ profile,difficulty,stock:'river',startEpoch:3 }),
    },
    clients:new Map([0,2].map(i => [i,{readyState:1}])), ready:[true,false,true,false],
  }
  assert.equal(configure(room,0,{type:'start'},()=>true),undefined)
  checkSave(room.data)
  assert.equal(room.data.game.settings.difficulty,difficulty)
  return room.data
}

function track(game,seat) {
  const home = game.entities.find(e => e.owner === seat && e.type === 'town')
  return {
    seat, start:{x:home.x,z:home.z}, construction:[], expansion:[],
    epochs:[{tick:0,epoch:game.players[seat].epoch}], firstAttackTick:null,
    firstMoveTick:null, firstEngageMoveTick:null, firstDamageTick:null,
    outpostIron:0, farmFood:0, attackOrders:0, orders:0, workerTicks:{},
    longestStallTicks:0, lastProgressTick:0,
  }
}

function measure(data) {
  const {game} = data
  const players = bots.map(seat => track(game,seat))
  const bySeat = new Map(players.map(p => [p.seat,p]))
  const sites = new Map()
  let longestStallTicks = 0
  while (game.tick < limit && game.winner === null) {
    const start = data.replay.orders.length
    runComputers(data,command)
    for (const {player,tick,cmd} of data.replay.orders.slice(start)) {
      const p = bySeat.get(player)
      p.orders++
      if (cmd.type === 'move') {
        p.firstMoveTick ??= tick
        if (cmd.engage) p.firstEngageMoveTick ??= tick
      }
      if (cmd.type === 'attack') {
        p.attackOrders++
        p.firstAttackTick ??= tick
      }
      // Assistance on an existing construction site is not a new order.
      if (cmd.type === 'build' && cmd.target === undefined) {
        const site = game.entities.find(e => e.owner === player && e.x === cmd.x && e.z === cmd.z && e.buildLeft)
        assert.ok(site,'missing foundation at tick '+tick)
        const entry = {id:site.id,kind:site.type,x:site.x,z:site.z,orderTick:tick,completedTick:null}
        sites.set(site.id,entry)
        p.construction.push(entry)
      }
    }

    // Snapshot after orders, before stepping. A delivery increases inventory
    // even if the AI just spent more than that amount in the same tick.
    const before = players.map(p => stock(game.players[p.seat]))
    const nextId = game.nextId
    const targets = [], deliveries = []
    for (const e of game.entities) {
      if (e.owner < 0 || !e.hp || e.planned) continue
      targets.push({e,hp:e.hp,maxHp:e.maxHp,populating:e.order?.type === 'populate'})
      if (e.type !== 'villager') continue
      const p=bySeat.get(e.owner)
      if(e.load&&e.order?.type==='gather'&&e.order.returning){
        const source=game.entities.find(item=>item.id===e.order.target)
        if(source?.type==='farm')deliveries.push({worker:e,stat:p,amount:e.load,key:'farmFood'})
        else if(e.resource==='iron'&&nearestDepot(game,e)?.type==='settlement')
          deliveries.push({worker:e,stat:p,amount:e.load,key:'outpostIron'})
      }
      const workerTicks = p.workerTicks
      const task = e.order?.type === 'gather'
        ? game.entities.find(target => target.id === e.order.target)?.type ?? 'return'
        : e.order?.type ?? 'idle'
      workerTicks[task] = (workerTicks[task] ?? 0)+1
    }
    step(game)
    for(const {worker,stat,amount,key} of deliveries)if(worker.load===0)stat[key]+=amount
    data.fog = updateVision(game,data.fog)
    checkpoint(data)

    // References survive removal from game.entities on a lethal hit.
    // Exclude staffing transfers and HP rescaling on promotion.
    for (const {e,hp,maxHp,populating} of targets) {
      if (e.hp >= hp || e.maxHp !== maxHp || (populating && !e.hp && !e.order)) continue
      const attacker = players.find(p => p.seat !== e.owner)
      attacker.firstDamageTick ??= game.tick
      attacker.lastProgressTick = game.tick
    }
    for (const e of game.entities) {
      if (e.owner < 0) continue
      const p = bySeat.get(e.owner)
      if (e.id >= nextId) p.lastProgressTick = game.tick
      const site = sites.get(e.id)
      if (!site || e.buildLeft) continue
      sites.delete(e.id)
      site.completedTick = game.tick
      p.lastProgressTick = game.tick
      if (isDepot(e.type)) p.expansion.push({
        id:e.id,tick:game.tick,x:e.x,z:e.z,distance:Math.hypot(e.x-p.start.x,e.z-p.start.z),
      })
    }
    for (const [i,p] of players.entries()) {
      const current = game.players[p.seat]
      if (current.epoch !== p.epochs.at(-1).epoch) {
        p.epochs.push({tick:game.tick,epoch:current.epoch})
        p.lastProgressTick = game.tick
      }
      if (resources.some(key => current[key] > before[i][key])) p.lastProgressTick = game.tick
      p.longestStallTicks = Math.max(p.longestStallTicks,game.tick-p.lastProgressTick)
    }
    // A defeated side may spend its final minute without workers or troops
    // while the winner is still damaging buildings. Separate losing-side
    // inactivity from a match where both sides have stopped making progress.
    longestStallTicks = Math.max(longestStallTicks,game.tick-Math.max(...players.map(p => p.lastProgressTick)))
  }
  for (const p of players) p.unusedStock = stock(game.players[p.seat])
  return {players,longestStallTicks}
}

const report = {
  scenario:'river', tickRate:10, tickLimit:limit, stallTicks,
  definitions:{
    stalled:'Neither side made progress for 600 consecutive ticks.',
    longestStallTicks:'Ticks without a deposit, a new unit, a completed building, an epoch change or damage dealt. Reported per side and jointly.',
    firstAttackTick:'First accepted explicit attack order. Automatic combat may precede this.',
    firstDamageTick:'First net HP loss observed on the opposing army or its buildings during a tick.',
    expansion:'Completed new settlement or town. Distance from original town in map metres.',
    outpostIron:'Iron unloaded at settlements before staffing bonuses.',
    farmFood:'Food unloaded from fields before staffing bonuses.',
    workerTicks:'Villager time by order or gathering source, including trips to drop off cargo.',
    unusedStock:'Inventory at victory or timeout, excluding cargo.',
  },
  runs:[],
}
await mkdir(folder,{recursive:true})
console.log('profile level   ticks winner firstHit build/attack/expansion per seat (1,3) stalled replay')
for (const profile of ['EE','AoC']) {
  let baseline
  for (const difficulty of ['easy','medium','hard']) {
    const data = launch(profile,difficulty)
    const {game} = data
    const map = checksum(game.entities.map(({id,type,owner,x,z})=>[id,type,owner,x,z]))
    report.mapHash ??= map
    assert.equal(map,report.mapHash,'map changed')
    const initial = checksum({...game,settings:{...game.settings,difficulty:undefined}})
    baseline ??= initial
    assert.equal(initial,baseline,'unequal initial conditions within profile')
    const {players,longestStallTicks} = measure(data)
    const {tick,winner} = game
    const timedOut = winner === null
    const stalled = longestStallTicks >= stallTicks
    const firstDamageTick = players.map(p => p.firstDamageTick).filter(t => t !== null).sort((a,b)=>a-b)[0] ?? null

    const save = JSON.stringify(data)
    const restored = JSON.parse(save)
    checkSave(restored)
    const hash = checksum(game)
    assert.equal(checksum(replay(restored.replay,tick)),hash,profile+' '+difficulty+' replay mismatch')
    const file = profile+'-'+difficulty+'.json'
    await writeFile(folder+'/'+file,save)
    report.runs.push({
      profile,difficulty,tick,winner,timedOut,stalled,longestStallTicks,firstDamageTick,players,
      replay:{ file,verified:true,hash,checkpoints:data.replay.checks.length,orders:data.replay.orders.length },
    })
    const summary = players.map(p => [p.construction[0]?.orderTick??'-',p.firstAttackTick??'-',p.expansion[0]?.tick??'-'].join('/'))
    console.log(profile,difficulty,tick,winner??'timeout',firstDamageTick??'-',...summary,stalled,'OK')
  }
}
await writeFile(folder+'/difficulty.json',JSON.stringify(report,null,2)+'\n')
