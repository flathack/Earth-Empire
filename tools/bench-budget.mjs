// Reproducible safe versus raided city spending measurement for #127.
// Run with: node tools/bench-budget.mjs docs/bench/budget-safety.json
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {dirname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createGame,command,step} from '../src/sim.js'
import {botCommands} from '../src/bot.js'
import {canTarget,playerView,updateVision} from '../src/visibility.js'
import {checkSave} from '../src/saves.js'
import {checkSite} from '../web/construction.js'
import {recordFrom,recordOrder,checkpoint,checksum,replay} from '../src/replay.js'

const profiles=['EE','AoC']
const difficulties=['easy','medium','hard']
const resources=['food','wood','stone','gold','iron']
const guards={easy:5,medium:6,hard:9}
const limit=2000
const raidSize=6
const tickRate=10

const stock=p=>Object.fromEntries(resources.map(key=>[key,p[key]]))
const near=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function emptySpending(){
  return Object.fromEntries(['replacement','initial','upgrade','advance'].map(kind=>
    [kind,{orders:0,...Object.fromEntries(resources.map(key=>[key,0]))}]))
}

function setup(profile,difficulty,attack){
  const game=createGame(2,{profile,difficulty,startEpoch:4,stock:'river'})
  const own=type=>game.entities.filter(e=>e.owner===0&&e.type===type)
  const fill=(type,count,position)=>{
    let index=0
    while(own(type).length<count){
      const entity=structuredClone(own(type)[0])
      entity.id=game.nextId++
      Object.assign(entity,position(index++))
      game.entities.push(entity)
    }
  }
  fill('villager',6,i=>({x:-12+i*.7,z:10}))
  fill('soldier',guards[difficulty],i=>({x:-6+i*.8,z:13}))
  const barracks=own('barracks')[0]
  let spot
  for(const [x,z] of [[-18,17],[-18,13],[-2,10],[-18,22],[-2,22]]){
    if(!checkSite(game.entities,0,'barracks',{x,z},game.settings).error){spot={x,z};break}
  }
  assert.ok(spot,'No free deterministic barracks site')
  const second=structuredClone(barracks)
  second.id=game.nextId++
  Object.assign(second,spot)
  game.entities.push(second)
  for(const player of game.players)
    Object.assign(player,{food:1200,wood:0,stone:0,gold:625,iron:625})
  const town=own('town')[0]
  // Remove the enemy camp except for one indestructible dummy town. This keeps
  // the match running while the only attack is the scripted raid below.
  game.entities=game.entities.filter(e=>e.owner!==1||e.type==='town')
  const dummy=game.entities.find(e=>e.owner===1&&e.type==='town')
  Object.assign(dummy,{hp:1e9,maxHp:1e9})
  const ownInitialHash=checksum({
    settings:game.settings, player:game.players[0],
    entities:game.entities.filter(e=>e.owner!==1),
  })
  if(attack){
    const template=structuredClone(own('soldier')[0])
    Object.assign(template,{owner:1,order:null})
    delete template.shot
    delete template.cooldown
    for(let i=0;i<raidSize;i++){
      const angle=i*2*Math.PI/raidSize
      const enemy=structuredClone(template)
      enemy.id=game.nextId++
      enemy.x=town.x+Math.cos(angle)*4.5
      enemy.z=town.z+Math.sin(angle)*4.5
      game.entities.push(enemy)
    }
  }
  return {game,town,ownInitialHash}
}

export function runScenario(profile,difficulty,attack,{limitTicks=limit}={}){
  const {game,town,ownInitialHash}=setup(profile,difficulty,attack)
  const initialStock=stock(game.players[0])
  const data={version:1,seats:['a','b'],game,fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  const spending=emptySpending()
  const losses={soldiers:0,villagers:0,enemySoldiers:0}
  const advanceTicks=[]
  const sequences=[0,0]
  let unreplaced=0,openingPurchases=[],openingStock=null
  const issue=(seat,cmd)=>{
    assert.ok(canTarget(game,data.fog[seat],cmd,seat),`target for ${seat} ${JSON.stringify(cmd)}`)
    const before=stock(game.players[seat])
    const error=command(game,seat,cmd)
    assert.equal(error,null,`${profile} ${difficulty} ${seat} ${JSON.stringify(cmd)}`)
    recordOrder(data,seat,++sequences[seat],cmd)
    if(seat!==0)return
    const spent=Object.fromEntries(resources.map(key=>[key,before[key]-game.players[0][key]]))
    if(cmd.type==='train'&&cmd.kind!=='villager'){
      const kind=unreplaced>0?'replacement':'initial'
      if(unreplaced>0)unreplaced--
      spending[kind].orders++
      for(const key of resources)spending[kind][key]+=spent[key]
    }else if(cmd.type==='upgrade'||cmd.type==='advance'){
      spending[cmd.type].orders++
      for(const key of resources)spending[cmd.type][key]+=spent[key]
      if(cmd.type==='advance')advanceTicks.push(game.tick)
    }
  }
  const alive=(owner,types)=>game.entities.filter(e=>e.owner===owner&&types.includes(e.type)&&e.hp>0)
  while(game.tick<limitTicks&&game.winner===null){
    if(game.tick%10===0){
      const view=playerView(game,0,data.fog[0])
      const orders=botCommands(view,0)
      if(game.tick===0){
        openingPurchases=orders.filter(o=>['train','upgrade','advance'].includes(o.type))
          .map(o=>o.type==='train'?`${o.type}:${o.kind}`:o.type)
      }
      for(const cmd of orders)issue(0,cmd)
      if(game.tick===0)openingStock=stock(game.players[0])
      if(attack){
        const enemies=alive(1,['soldier'])
        if(enemies.length){
          const defenders=alive(0,['soldier'])
          const target=defenders.length?defenders.reduce((a,b)=>
            near(a,enemies[0])<=near(b,enemies[0])?a:b):town
          const idle=enemies.filter(e=>e.order?.type!=='attack'||e.order.target!==target.id).map(e=>e.id)
          if(idle.length)issue(1,{type:'attack',ids:idle,target:target.id})
        }
      }
    }
    const ownBefore=alive(0,['soldier','villager']),enemyBefore=alive(1,['soldier'])
    step(game)
    for(const entity of ownBefore){
      if(entity.hp>0)continue
      if(entity.type==='soldier'){losses.soldiers++;unreplaced++}
      else if(entity.type==='villager')losses.villagers++
    }
    for(const entity of enemyBefore)if(entity.hp<=0)losses.enemySoldiers++
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
  }
  const stateHash=checksum(game)
  const restored=JSON.parse(JSON.stringify(data))
  checkSave(restored)
  const replayHash=checksum(replay(restored.replay,game.tick))
  assert.equal(replayHash,stateHash,`${profile} ${difficulty} attack=${attack} replay mismatch`)
  return {
    profile,difficulty,attack,ownInitialHash,initialStock,initialHash:checksum(data.replay.initial.game),
    endTick:game.tick,winner:game.winner,
    openingPurchases,openingStock,
    advanceTicks,advanceTick:advanceTicks[0]??null,
    spending,losses,townHp:town.hp,
    finalStock:stock(game.players[0]),
    orderHash:checksum(data.replay.orders),stateHash,replayVerified:true,
  }
}

export function measure({repetitions=3,limitTicks=limit,verbose=true}={}){
  const report={
    version:1,scenario:'river',tickRate,limitTicks,
    raid:{size:raidSize,distance:4.5,intervalTicks:10},
    definitions:{
      attack:'Six scripted enemy soldiers at 4.5 m around the own town attack the nearest own soldier every decision tick; without them the city is safe.',
      opening:'Strategic own purchases at tick 0 before the first simulation step and remaining own stock.',
      ownInitialHash:'Hash of own player, own entities and neutral map before adding the scripted raid.',
      initialStock:'Own stock at tick 0 before any command.',
      replacement:'Own soldier training matched against prior own soldier deaths; unmatched training counts as initial.',
      advance:'First accepted epoch-advance order, in ticks since match start (100 ms per tick).',
      losses:'Soldiers or villagers alive before a step whose HP is zero after it.',
      deterministic:'Three fresh constructions and simulations per case must produce identical summaries.',
    },
    runs:[],
  }
  for(const profile of profiles)for(const difficulty of difficulties)for(const attack of [false,true]){
    const samples=Array.from({length:repetitions},()=>runScenario(profile,difficulty,attack,{limitTicks}))
    const first=samples[0]
    for(const sample of samples.slice(1))assert.deepEqual(sample,first,'non-deterministic run')
    report.runs.push({...first,repetitions,spread:{
      advanceTick:0,ownSoldierLosses:0,replacementOrders:0,
    }})
    if(verbose)console.log(profile,difficulty,attack?'attack':'safe','tick',first.advanceTick??'-',
      'losses',first.losses.soldiers,'replacement',first.spending.replacement.orders,
      'initial',first.spending.initial.orders,repetitions+'x identical')
  }
  return report
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const file=process.argv[2]??'build/ai/budget-safety.json'
  const report=measure()
  await mkdir(dirname(file),{recursive:true})
  await writeFile(file,JSON.stringify(report,null,2)+'\n')
  console.log('wrote',file)
}
