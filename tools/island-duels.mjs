// Fixed 10 Hz duels. Output one JSON object per match for offline comparison.
import assert from 'node:assert/strict'
import {isDepot} from '../web/civic.js'
import {footprint} from '../web/construction.js'
import {catalogue} from '../web/army.js'
import {hostile,command,step,createGame,withRoles,effectiveRange} from '../src/sim.js'
import {runComputers} from '../src/computers.js'
import {updateVision,playerView} from '../src/visibility.js'
import {recordFrom,checkpoint,checksum,replay} from '../src/replay.js'
import {resources} from '../web/tribute.js'
import {availableWorker} from '../src/workforce.js'
import {landSegment,terrainPath} from '../web/terrain-rules.js'

const seed=Number(process.env.ISLAND_SEED??42)
assert.ok(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff,'ISLAND_SEED must be a u32')
const limit=Number(process.env.ISLAND_TICKS??6000)
assert.ok(Number.isSafeInteger(limit)&&limit>0,'ISLAND_TICKS must be a positive integer')

// The published paired benchmark includes the original fort revision in
// its checkpoint hashes. Leave live rules untouched for new measurements.
const baseline=process.env.ISLAND_BASELINE
assert.ok(baseline===undefined||['3cec353','3ec77cf'].includes(baseline),'Unknown island baseline')
const camps=process.env.ISLAND_CAMPS??'all'
assert.ok(['all','normal','swapped'].includes(camps),'ISLAND_CAMPS must be all, normal or swapped')

function counters(){
  return Object.fromEntries(resources.map(k=>[k,0]))
}

function run(settings){
  const game=withRoles(createGame(2,settings),['computer','computer'])
  if(baseline==='3cec353'){game.forts=2;game.transport=2}
  if(baseline==='3ec77cf')game.transport=4
  // The two economic profiles start identical. Keep map coordinates, IDs,
  // entity order and neutral resources fixed. Swap before vision or replay.
  if(camps==='swapped'){
    assert.deepEqual(game.players[0],game.players[1])
    for(const entity of game.entities)if(entity.owner>=0)entity.owner=1-entity.owner
  }
  const data={game,fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  const players=game.players.map(()=>({trips:counters(),mineralAtSettlement:0,cargo:counters(),build:[],ages:{},loads:[],landings:[],firstAttack:null,maxIdle:0,boatOrders:0,outOfReach:0,townDamage:0,
    decisions:{},landingsUnreachable:0,landingsWithoutBase:0,unreachableWithoutBase:0,woodAtAge5:null,woodAfter5:0,maxIdleAfter5:0,workersEnd:0,maxWorkers:0,villagerDeaths:0,
    farmsEnd:0,granariesEnd:0,barracksEnd:0,idleSamples:0,availableSamples:0,workerSamples:0,woodWorkerSamples:0,foodWorkerSamples:0,samplesAfter5:0,idleSamplesAfter5:0,availableSamplesAfter5:0,workerSamplesAfter5:0,woodWorkerSamplesAfter5:0,foodWorkerSamplesAfter5:0}))
  // Observe actual unloads, including concurrent transports. These totals
  // never enter the AI's filtered view or the replay.
  const shores=players.map((_,owner)=>game.entities.find(e=>e.owner===owner&&e.type==='town'))
  const shorePoints=shores.map(e=>e?{x:e.x,z:e.z}:null)
  const seenWorkers=new Set(game.entities.filter(e=>e.type==='villager'&&e.owner>=0).map(e=>e.id))
  const arrivals=new Map()
  const traces=[]
  const tracked=new Map()
  const trace=process.env.ISLAND_TRACE_ROUTES==='1'
  const waves=players.map(()=>({units:0,earlyLosses:0,defenders:0,contested:0,maxGap:0}))
  let last=[0,0]
  const rejected={}
  while(game.winner===null&&game.tick<limit){
    runComputers(data,(game,seat,cmd)=>{
      const passengers=cmd.type==='disembark'?game.entities.find(e=>e.id===cmd.ids[0]).passengers:null
      const error=command(game,seat,cmd)
      if(error){
        const key=cmd.type+' '+error
        rejected[key]=(rejected[key]||0)+1
        return error
      }
      const info=players[seat]
      info.decisions[cmd.type]=(info.decisions[cmd.type]??0)+1
      if(cmd.type==='attack'){
        info.firstAttack??=game.tick
        const target=game.entities.find(e=>e.id===cmd.target)
        if(trace&&target.type!=='boat'){
          for(const id of cmd.ids){
            const entry=tracked.get(id)
            if(!entry)continue
            const path=terrainPath(game.settings,entry.exit,target)
            entry.exit.attack={tick:game.tick,target:target.id,waypoints:path?.length??null}
            tracked.delete(id)
          }
        }
        if(target.type==='boat'){
          info.boatOrders++
          for(const id of cmd.ids){
            const unit=game.entities.find(e=>e.id===id)
            const weapon=catalogue(settings.profile).byId.get(unit.unit)
            const reach=effectiveRange(game,unit,weapon)+footprint(target)
            if(Math.hypot(unit.x-target.x,unit.z-target.z)>reach+1e-8)info.outOfReach++
          }
        }
      }
      if(cmd.type==='board'){
        info.loads.push([game.tick,cmd.ids.length])
        for(const id of cmd.ids)tracked.delete(id)
      }
      if(passengers){
        const wave=waves[seat],home=shores[seat]
        const defenders=game.entities.filter(e=>e.type==='soldier'&&e.owner!==seat&&
          e.x*home.x+e.z*home.z<0).length
        wave.defenders+=defenders
        wave.contested+=Number(defenders>=passengers.length)
        wave.units+=passengers.length
        if(info.landings.length)wave.maxGap=Math.max(wave.maxGap,game.tick-info.landings.at(-1))
        info.landings.push(game.tick)
        const unreachable=shorePoints[1-seat]&&!landSegment(game.settings,{x:cmd.x,z:cmd.z},shorePoints[1-seat])
        // Preserve the published straight-line counter, but also check
        // whether the pathfinder can walk around the intervening coast.
        if(unreachable){
          info.landingsUnreachable++
          if(trace){
            const path=terrainPath(game.settings,cmd,shorePoints[1-seat])
            const view=playerView(game,seat,data.fog[seat],false)
            const land=view.entities.filter(e=>!e.remembered&&e.type!=='boat')
            const visible=land.filter(e=>hostile(view,seat,e.owner))
            const bases=land.filter(e=>e.owner===seat&&['town','capital','settlement','barracks'].includes(e.type))
            const exits=passengers.map(unit=>{
              const route=target=>terrainPath(game.settings,unit,target)!==null
              return {id:unit.id,x:unit.x,z:unit.z,city:route(shorePoints[1-seat]),
                contacts:visible.filter(route).map(e=>e.id),bases:bases.filter(route).map(e=>e.id)}
            })
            for(const exit of exits)tracked.set(exit.id,{exit})
            traces.push({exits,visible:visible.map(e=>e.id),bases:bases.map(e=>e.id),seed,camps,profile:settings.profile,difficulty:settings.difficulty,
              tick:game.tick,seat,x:cmd.x,z:cmd.z,waypoints:path?.length??null})
          }
        }
        const hasBase=game.entities.some(e=>e.owner===seat&&e.hp>0&&!e.buildLeft&&['town','capital','settlement','barracks'].includes(e.type))
        if(!hasBase){
          info.landingsWithoutBase++
          if(unreachable)info.unreachableWithoutBase++
        }
        for(const unit of passengers)arrivals.set(unit.id,{unit,wave,tick:game.tick})
      }
      if(cmd.type==='build'&&cmd.kind)info.build.push([game.tick,cmd.kind])
      // A repeated march or gather order is not strategic progress.
      if(['attack','board','disembark','train','research','upgrade','advance'].includes(cmd.type)||
          cmd.type==='build'&&cmd.kind)last[seat]=game.tick
      return null
    })
    const towns=game.entities.filter(e=>e.type==='town'||e.type==='capital')
    const hp=towns.map(e=>e.hp)
    // Keep references through step, which can remove dead workers. A
    // deposit clears both the load and returning flag. Cargo excludes bonuses.
    const carriers=game.entities.filter(e=>e.type==='villager'&&e.load>0&&e.order?.type==='gather')
      .map(e=>[e,e.resource,e.load])
    const depots=game.entities.filter(e=>isDepot(e.type)&&!e.buildLeft&&e.hp>0)
    step(game)
    for(const [id,{unit,wave,tick}] of arrivals){
      if(unit.hp<=0)wave.earlyLosses++
      if(unit.hp<=0||game.tick-tick>=200)arrivals.delete(id)
    }
    for(const [worker,resource,amount] of carriers){
      if(worker.load!==0||worker.order?.returning!==false)continue
      const info=players[worker.owner]
      if(resource==='wood'&&game.players[worker.owner].epoch>=5)info.woodAfter5+=amount
      info.trips[resource]++
      info.cargo[resource]+=amount
      // Only count unambiguous handoffs. Two overlapping delivery
      // radii or a depot completed during this tick may undercount.
      if(['iron','stone','gold'].includes(resource)){
        const near=depots.filter(e=>e.owner===worker.owner&&
          Math.hypot(worker.x-e.x,worker.z-e.z)<=footprint(e)+0.4+1e-8)
        if(near.length===1&&near[0].type==='settlement')info.mineralAtSettlement+=amount
      }
    }
    towns.forEach((town,i)=>players[town.owner].townDamage+=Math.max(0,hp[i]-town.hp))
    // Count missing worker identities over the game.
    for(const e of game.entities)if(e.type==='villager'&&e.owner>=0)seenWorkers.add(e.id)
    for(const seat of [0,1]){
      const count=game.entities.filter(e=>e.type==='villager'&&e.owner===seat).length
      players[seat].maxWorkers=Math.max(players[seat].maxWorkers,count)
    }
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
    for(const [seat,info] of players.entries()){
      info.maxIdle=Math.max(info.maxIdle,game.tick-last[seat])
      if(game.players[seat].epoch>settings.startEpoch)
        info.ages[game.players[seat].epoch]??=game.tick
      if(info.ages[5]!==undefined){
        if(info.woodAtAge5===null)info.woodAtAge5=game.players[seat].wood
        info.maxIdleAfter5=Math.max(info.maxIdleAfter5,game.tick-last[seat])
      }
    }
    if(game.tick>0&&game.tick%600===0){
      for(const [seat,info] of players.entries()){
        const own=game.entities.filter(e=>e.owner===seat)
        const workers=own.filter(e=>e.type==='villager')
        const idle=workers.filter(e=>!e.order).length
        const available=workers.filter(e=>availableWorker(e)).length
        const woodWorkers=workers.filter(e=>e.order?.type==='gather'&&game.entities.find(t=>t.id===e.order.target)?.type==='tree').length
        const foodWorkers=workers.filter(e=>{const t=e.order?.type==='gather'&&game.entities.find(t=>t.id===e.order.target);return t&&['farm','berries'].includes(t.type)}).length
        info.workerSamples+=workers.length
        info.idleSamples+=idle
        info.availableSamples+=available
        info.woodWorkerSamples+=woodWorkers
        info.foodWorkerSamples+=foodWorkers
        if(info.ages[5]!==undefined){
          info.samplesAfter5++
          info.idleSamplesAfter5+=idle
          info.availableSamplesAfter5+=available
          info.workerSamplesAfter5+=workers.length
          info.woodWorkerSamplesAfter5+=woodWorkers
          info.foodWorkerSamplesAfter5+=foodWorkers
        }
      }
    }
  }
  for(const [seat,info] of players.entries()){
    const own=game.entities.filter(e=>e.owner===seat)
    info.workersEnd=own.filter(e=>e.type==='villager').length
    info.farmsEnd=own.filter(e=>e.type==='farm'&&!e.buildLeft).length
    info.granariesEnd=own.filter(e=>e.type==='granary'&&!e.buildLeft).length
    info.barracksEnd=own.filter(e=>e.type==='barracks'&&!e.buildLeft).length
    const live=new Set(own.filter(e=>e.type==='villager').map(e=>e.id))
    info.villagerDeaths=[...seenWorkers].filter(id=>!live.has(id)).length
  }
  for(const [seat,info] of players.entries())
    info.stock=Object.fromEntries(resources.map(k=>[k,game.players[seat][k]]))
  for(const entry of traces)console.error(JSON.stringify(entry))
  const hash=checksum(game)
  assert.equal(checksum(replay(data.replay,game.tick)),hash)
  const comparison=camps==='all'?{}:{camps,winningCamp:game.winner===null?null:
    camps==='swapped'?1-game.winner:game.winner}
  return {...settings,...comparison,tick:game.tick,winner:game.winner,players,waves,rejected,hash}
}

for(const terrainKind of camps==='all'?[4,5]:[5])for(const profile of ['EE','AoC'])for(const difficulty of ['easy','medium','hard']){
  console.log(JSON.stringify(run({profile,difficulty,mapType:'generated',terrainKind,
    seed,mapSize:0,startEpoch:3,stock:'river'})))
}
