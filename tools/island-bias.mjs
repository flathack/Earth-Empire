// Multi-seed small-island start-advantage study (#218).
// Separates map orientation, site search (barracks/mining camp), pickup point,
// command order (reverse), and player ID (swapped) across original and fresh
// independent seeds on current main rules, verifying full replay checksums.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {availableParallelism} from 'node:os'
import {fileURLToPath} from 'node:url'
import {isDepot} from '../web/civic.js'
import {footprint} from '../web/construction.js'
import {resources} from '../web/tribute.js'
import {kernel} from '../web/kernel.js'
import {worldSize} from '../web/terrain-rules.js'
import {command,createGame,step,withRoles} from '../src/sim.js'
import {botCommands} from '../src/bot.js'
import {near as withinReach} from '../src/transport.js'
import {canTarget,playerView,updateVision} from '../src/visibility.js'
import {checkpoint,checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {campOf,campOrientation,summarizeTriples} from './island-bias-lib.mjs'

const ORIGINAL_SEEDS=[17,42,73,89,137,211]
const EXTRA_SEEDS=[11,23,29,31,37,53,61,67,79,97,101,193]

function counters(){
  return Object.fromEntries(resources.map(k=>[k,0]))
}

function runComputersOrdered(data,submit,reverseOrder){
  const {game,fog}=data
  if(game.tick%10!==0||!game.roles)return
  const seats=reverseOrder?[1,0]:[0,1]
  for(const seat of seats){
    if(game.roles[seat]!=='computer')continue
    const view=playerView(game,seat,fog[seat],false)
    for(const cmd of botCommands(view,seat)){
      if(cmd.type==='board'){
        const own=id=>game.entities.find(e=>e.id===id&&e.owner===seat)
        const ship=own(cmd.target)
        if(!ship||!cmd.ids.map(own).every(e=>e&&withinReach(game.settings,ship,e)))continue
      }
      if(canTarget(game,fog[seat],cmd,seat)&&!submit(game,seat,cmd))recordOrder(data,seat,null,cmd)
    }
  }
}

function inspectGeometry(seed){
  const game=createGame(2,{mapType:'generated',terrainKind:5,mapSize:0,seed,profile:'EE',difficulty:'medium',startEpoch:3,stock:'river'})
  worldSize(game.settings)
  const camps=[0,1].map(owner=>{
    const town=game.entities.find(e=>e.owner===owner&&e.type==='town')
    const bar1=game.entities.find(e=>e.owner===owner&&e.type==='barracks')
    const villagers=game.entities.filter(e=>e.owner===owner&&e.type==='villager')
    const trees=game.entities.filter(e=>e.type==='tree'&&Math.hypot(e.x-town.x,e.z-town.z)<14)
    const near=type=>Number(Math.min(...game.entities.filter(e=>e.type===type).map(e=>Math.hypot(e.x-town.x,e.z-town.z))).toFixed(2))
    let dockAttempt=null,dockPoint=null,rallyPoint=null,seaDistance=null
    for(let attempt=0;attempt<8;attempt++){
      const ptr=kernel.terrain_expedition(town.x,town.z,attempt)
      if(!ptr)continue
      const pts=new Float64Array(kernel.memory.buffer,ptr,10)
      dockAttempt=attempt
      dockPoint={x:Number(pts[0].toFixed(2)),z:Number(pts[1].toFixed(2))}
      rallyPoint={x:Number(pts[4].toFixed(2)),z:Number(pts[5].toFixed(2))}
      seaDistance=Number(Math.hypot(pts[6]-pts[2],pts[7]-pts[3]).toFixed(2))
      break
    }
    return {
      town:{x:Number(town.x.toFixed(2)),z:Number(town.z.toFixed(2))},
      barracks1:{x:Number(bar1.x.toFixed(2)),z:Number(bar1.z.toFixed(2))},
      sideSign:town.z<0?-1:1,
      orientation:campOrientation(town,villagers[0],trees),
      distances:{gold:near('gold'),iron:near('iron'),stone:near('stone'),berries:near('berries'),tree:near('tree'),fish:near('fish')},
      expedition:{attempt:dockAttempt,dock:dockPoint,rally:rallyPoint,seaDistance},
    }
  })
  return {seed,camps}
}

function runDuel({seed,profile,difficulty,mode,limit}){
  const settings={mapType:'generated',terrainKind:5,mapSize:0,seed,profile,difficulty,startEpoch:3,stock:'river'}
  const game=withRoles(createGame(2,settings),['computer','computer'])
  if(mode==='swapped'){
    assert.deepEqual(game.players[0],game.players[1])
    for(const entity of game.entities)if(entity.owner>=0)entity.owner=1-entity.owner
  }
  const data={game,fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  const towns=[0,1].map(owner=>game.entities.find(e=>e.owner===owner&&e.type==='town'))
  const players=[0,1].map(()=>({
    cargo:counters(),mineralAtSettlement:0,landings:0,
    dockTick:null,dockDone:null,dockDistTown:null,
    campTick:null,campDone:null,campDistDock:null,
    bar2Tick:null,bar2Done:null,bar2DistDock:null,
    age4:null,age5:null,firstLand:null,
  }))
  const rejected={}
  const reverseOrder=mode==='reverse'
  while(game.winner===null&&game.tick<limit){
    runComputersOrdered(data,(game,seat,cmd)=>{
      const error=command(game,seat,cmd)
      if(error){
        const key=cmd.type+' '+error
        rejected[key]=(rejected[key]??0)+1
        return error
      }
      const p=players[seat]
      if(cmd.type==='build'){
        if(cmd.kind==='dock'&&p.dockTick===null){
          p.dockTick=game.tick
          p.dockDistTown=Number(Math.hypot(cmd.x-towns[seat].x,cmd.z-towns[seat].z).toFixed(2))
        }
        if(cmd.kind==='settlement'&&p.campTick===null){
          p.campTick=game.tick
          const dock=game.entities.find(e=>e.owner===seat&&e.type==='dock')
          if(dock)p.campDistDock=Number(Math.hypot(cmd.x-dock.x,cmd.z-dock.z).toFixed(2))
        }
        if(cmd.kind==='barracks'&&p.bar2Tick===null){
          p.bar2Tick=game.tick
          const dock=game.entities.find(e=>e.owner===seat&&e.type==='dock')
          if(dock)p.bar2DistDock=Number(Math.hypot(cmd.x-dock.x,cmd.z-dock.z).toFixed(2))
        }
      }
      if(cmd.type==='disembark'){
        p.landings++
        p.firstLand??=game.tick
      }
      return null
    },reverseOrder)
    const carriers=game.entities.filter(e=>e.type==='villager'&&e.load>0&&e.order?.type==='gather')
      .map(e=>[e,e.resource,e.load])
    const depots=game.entities.filter(e=>isDepot(e.type)&&!e.buildLeft&&e.hp>0)
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
    for(const [worker,resource,amount] of carriers){
      if(worker.load!==0||worker.order?.returning!==false)continue
      players[worker.owner].cargo[resource]+=amount
      if(['iron','stone','gold'].includes(resource)){
        const near=depots.filter(e=>e.owner===worker.owner&&
          Math.hypot(worker.x-e.x,worker.z-e.z)<=footprint(e)+0.4+1e-8)
        if(near.length===1&&near[0].type==='settlement')players[worker.owner].mineralAtSettlement+=amount
      }
    }
    for(const seat of [0,1]){
      const p=players[seat]
      if(p.dockDone===null&&game.entities.some(e=>e.owner===seat&&e.type==='dock'&&!e.buildLeft))p.dockDone=game.tick
      if(p.campDone===null&&game.entities.some(e=>e.owner===seat&&e.type==='settlement'&&!e.buildLeft))p.campDone=game.tick
      if(p.bar2Done===null&&game.entities.filter(e=>e.owner===seat&&e.type==='barracks'&&!e.buildLeft).length>=2)p.bar2Done=game.tick
      if(p.age4===null&&game.players[seat].epoch>=4)p.age4=game.tick
      if(p.age5===null&&game.players[seat].epoch>=5)p.age5=game.tick
    }
  }
  const finalHash=checksum(game)
  const replayOk=checksum(replay(data.replay,game.tick))===finalHash
  assert.equal(replayOk,true,`replay mismatch seed=${seed} ${profile} ${difficulty} ${mode}`)
  return {
    winner:game.winner,
    camp:campOf(game.winner,mode),
    tick:game.tick,
    hash:finalHash,
    replayOk,
    rejected,
    players,
  }
}

async function runWorkerTask(seed,limit){
  const script=fileURLToPath(import.meta.url)
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[script,'--seed',String(seed),'--limit',String(limit)],{
      stdio:['ignore','pipe','pipe'],
    })
    let out='',err=''
    child.stdout.on('data',d=>{out+=d})
    child.stderr.on('data',d=>{err+=d})
    child.on('error',reject)
    child.on('close',code=>{
      if(code!==0)return reject(Error(`worker seed=${seed} exited ${code}: ${err}`))
      resolve(out.trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)))
    })
  })
}

const args=process.argv.slice(2)
const flag=(name,fallback)=>{
  const i=args.indexOf('--'+name)
  return i>=0&&i+1<args.length?args[i+1]:fallback
}
const singleSeed=flag('seed',null)
const limit=Number(flag('limit','36000'))
const workers=Number(flag('workers',String(Math.min(12,availableParallelism()))))
const outPath=flag('out',null)

if(singleSeed!==null){
  const seed=Number(singleSeed)
  const geometry=inspectGeometry(seed)
  for(const profile of ['EE','AoC']){
    for(const difficulty of ['easy','medium','hard']){
      const normal=runDuel({seed,profile,difficulty,mode:'normal',limit})
      const swapped=runDuel({seed,profile,difficulty,mode:'swapped',limit})
      const reverse=runDuel({seed,profile,difficulty,mode:'reverse',limit})
      console.log(JSON.stringify({seed,group:ORIGINAL_SEEDS.includes(seed)?'original':'extra',profile,difficulty,geometry,normal,swapped,reverse}))
    }
  }
}else{
  const seedList=(flag('seeds',null)?flag('seeds').split(',').map(Number):[...ORIGINAL_SEEDS,...EXTRA_SEEDS])
  const queue=[...seedList]
  const collected=[]
  async function pool(){
    while(queue.length){
      const seed=queue.shift()
      const rows=await runWorkerTask(seed,limit)
      collected.push(...rows)
    }
  }
  await Promise.all(Array.from({length:Math.min(workers,seedList.length)},pool))
  collected.sort((a,b)=>a.seed-b.seed||a.profile.localeCompare(b.profile)||
    ['easy','medium','hard'].indexOf(a.difficulty)-['easy','medium','hard'].indexOf(b.difficulty))
  if(outPath){
    writeFileSync(outPath,collected.map(r=>JSON.stringify(r)).join('\n')+'\n','utf8')
  }
  const orig=collected.filter(r=>r.group==='original')
  const extra=collected.filter(r=>r.group==='extra')
  console.log(JSON.stringify({
    all:summarizeTriples(collected),
    original:orig.length?summarizeTriples(orig):null,
    extra:extra.length?summarizeTriples(extra):null,
  },null,2))
}
