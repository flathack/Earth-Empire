// Run from the repository root with node tools/duel-seats.mjs.
// Output is JSON Lines. A and B refer to physical camps, not players.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {configure} from '../src/lobby.js'
import {runComputers} from '../src/computers.js'
import {command,createGame,step} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {checkpoint,checksum,replay} from '../src/replay.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {presetChoice} from '../web/civilizations.js'

// Default to the pre-volley rules from #331. EARTH_VOLLEY=1 opts in.
const volley=process.env.EARTH_VOLLEY==='1'
const maps={
  river:{},
  plains:{mapType:'plains',seed:42},
  generated:{mapType:'generated',terrainKind:1,mapSize:0,seed:42}
}
const keys=['food','wood','stone','gold','iron']
const position=e=>[e.x,e.z].map(n=>Number(n.toFixed(3)))
const camps=[1,3]

export function launch(map,seats,presets,experiment){
  const game=createGame(4,{profile:'AoC',difficulty:'hard',stock:'river',startEpoch:3,
    civilizations:'preset',...(experiment?.settings??maps[map])})
  if(volley||experiment){
    assert.ok(game.volley>=1,'Build with the new combat revision first')
    game.volley=1 // Keep the historical ground-only benchmark reproducible.
  }
  else delete game.volley
  // Before the lobby applies choices and visibility, transfer each whole
  // camp to its assigned seat. Spawn order, IDs and neutral objects stay put.
  experiment?.prepare(game)
  const layout=checksum(game.entities.map(e=>[e.id,e.type,e.x,e.z]))
  for(const e of game.entities){
    const camp=camps.indexOf(e.owner)
    if(camp>=0)e.owner=seats[camp]
  }
  const room={
    data:{game,version:1,seats:['host',null,'guest',null],
      roles:['observer','computer','observer','computer'],lobby:[0,1,2,3],choices:[null,null,null,null]},
    clients:new Map([0,2].map(i=>[i,{readyState:1}])),ready:[false,false,false,false]
  }
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  seats.forEach((seat,i)=>submit(0,{type:'civilization',seat,choice:presetChoice('AoC',presets[i])}))
  for(const i of [0,2])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  checkSave(room.data)
  return {data:room.data,layout}
}

// runComputers iterates players.keys(). Override only this local iteration,
// keeping indexes, player state, command validation and recording untouched.
export function decisions(data,reverse){
  if(data.game.tick%10)return
  if(!reverse)return runComputers(data,command)
  const {players}=data.game
  Object.defineProperty(players,'keys',{configurable:true,value:()=>[3,2,1,0].values()})
  try{runComputers(data,command)}finally{delete players.keys}
}

// Compare the visible physical state of each army and settlement rather
// than raw entity IDs. Reversing foundations changes newly allocated IDs.
function physical(game,seats){
  const rows=[]
  for(const seat of seats){
    const group=[]
    for(const e of game.entities){
      if(e.owner===seat)group.push([e.type,e.unit??'',e.x,e.z,e.hp,e.buildLeft??0])
    }
    group.sort((a,b)=>a[2]-b[2]||a[3]-b[3]||a[4]-b[4])
    rows.push(group)
  }
  return rows
}

function duel(map,seats,presets,reverse,trace){
  const {data,layout}=launch(map,seats,presets)
  const {game}=data
  const homes=seats.map(i=>game.entities.find(e=>e.owner===i&&e.type==='town'))
  const starts=homes.map(position)
  const guards=seats.map(i=>game.entities.filter(e=>e.owner===i&&e.type==='soldier').map(position))
  const build=[],attack=[],hit=[],death=[]
  let divergence=null
  let economy=null,orders=null
  function compare(stage){
    if(economy)return
    for(const key of keys){
      const stock=seats.map(i=>game.players[i][key])
      if(stock[0]!==stock[1]){
        economy={tick:game.tick,stage,key,stock}
        return
      }
    }
  }
  while(game.winner===null&&game.tick<12000){
    const n=data.replay.orders.length
    decisions(data,reverse)
    if(data.replay.orders.length!==n){
      const commands=[[],[]]
      for(const {player,cmd} of data.replay.orders.slice(n)){
        const i=seats.indexOf(player)
        if(cmd.type==='attack')attack[i]??=game.tick
        if(cmd.type==='build'&&cmd.kind==='barracks')build[i]??=position(cmd)
        commands[i].push(cmd.kind??(cmd.type==='gather'?game.entities.find(e=>e.id===cmd.target)?.type:cmd.type))
      }
      if(!orders&&commands[0].join()!==commands[1].join())orders={tick:game.tick,commands}
      compare('orders')
    }
    const before=[]
    if(death[0]==null||death[1]==null){
      for(const e of game.entities){
        const i=seats.indexOf(e.owner)
        if(i>=0&&e.type==='soldier'&&death[i]==null)before.push([i,e,e.hp])
      }
    }
    step(game)
    for(const [i,e,hp] of before){
      if(e.hp<hp)hit[i]??={tick:game.tick,unit:e.unit,id:e.id,damage:hp-e.hp,at:position(e)}
      if(!e.hp)death[i]??=game.tick
    }
    compare('step')
    if(!reverse)trace[game.tick]=physical(game,seats)
    else if(!divergence){
      const base=trace[game.tick],actual=physical(game,seats)
      for(let i=0;i<2;i++){
        const expected=base?.[i]??[],observed=actual[i]
        const n=Math.max(expected.length,observed.length)
        for(let j=0;j<n;j++){
          const a=expected[j],b=observed[j]
          if(!a||!b||a.some((value,k)=>value!==b[k])){
            divergence={tick:game.tick,camp:i?'B':'A',normal:a,reversed:b}
            break
          }
        }
        if(divergence)break
      }
    }
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
  }
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,game.tick)),checksum(game))
  return {map,layout,volley,seats,presets,reverse,starts,guards,build,economy,orders,attack,hit,death,divergence,
    tick:game.tick,winner:game.winner,camp:game.winner===null?null:game.winner===-1?'draw':seats[0]===game.winner?'A':'B'}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)for(const map of Object.keys(maps)){
  let layout
  for(const presets of [[2,2],[16,2],[2,16]]){
    for(const seats of [camps,[3,1]]){
      const trace=[]
      for(const reverse of [false,true]){
        const row=duel(map,seats,presets,reverse,trace)
        layout??=row.layout
        assert.equal(row.layout,layout)
        console.log(JSON.stringify(row))
      }
    }
  }
}
