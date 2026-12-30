// Counterfactuals for #333. Never replace a live spawn or change the generator.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {launch,decisions} from './duel-seats.mjs'
import {step} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {recordFrom,checkpoint,checksum,replay} from '../src/replay.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {footprint} from '../web/construction.js'
import {hasRiver,landPoint} from '../web/terrain-rules.js'

const seats=[1,3]
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const fixed=n=>Number(n.toFixed(3))
const point=e=>[fixed(e.x),fixed(e.z)]
const own=(g,i,type)=>g.entities.filter(e=>e.owner===i&&e.type===type)
const types=['berries','tree','stone','gold','iron']
export const maps={river:{},bridge:{}}
for(const seed of [17,42,73]){
  maps['plains'+seed]={mapType:'plains',seed}
  maps['generated'+seed]={mapType:'generated',terrainKind:1,mapSize:0,seed}
}
export const formations=['original','opposed','parallelA','parallelB']

// Find one shared pair of offsets for all three counterfactuals. Reject
// blocked locations even for the orientation that will not be used.
function offsets(game,towns,guards){
  const [a,b]=towns
  const heading=Math.atan2(b.z-a.z,b.x-a.x)
  const other=game.entities.filter(e=>!guards.includes(e))
  for(const radius of [6.4,5.6,4.8,4,3.6]){
    for(let i=0;i<=12;i++){
      const angle=heading+Math.ceil(i/2)*(i%2?-1:1)*Math.PI/36
      const x=Math.cos(angle),z=Math.sin(angle)
      const pair=[-.7,.7].map(d=>({x:x*radius-z*d,z:z*radius+x*d}))
      const clear=(town,sign)=>pair.every(offset=>{
        const p={x:town.x+sign*offset.x,z:town.z+sign*offset.z}
        return landPoint(game.settings,p.x,p.z,.35)&&other.every(e=>distance(p,e)>=footprint(e)+.35)
      })
      if(towns.every(t=>clear(t,1)&&clear(t,-1)))return pair
    }
  }
  throw Error('No common clear guard position')
}

export function setup(map,formation){
  assert.ok(Object.hasOwn(maps,map)&&formations.includes(formation))
  const {data}=launch(map,seats,[2,2],{settings:maps[map],prepare(game){
    // Put the second army on the opposite bank, leaving camp resources intact.
    if(map==='bridge')for(const e of game.entities){
      if(e.owner===0)e.owner=3
      else if(e.owner===3)e.owner=0
    }
  }})
  const {game}=data
  const towns=seats.map(i=>own(game,i,'town')[0])
  const guards=seats.map(i=>own(game,i,'soldier'))
  if(formation!=='original'){
    const pair=offsets(game,towns,guards.flat())
    for(const [i,town] of towns.entries()){
      const sign=formation==='parallelB'||formation==='opposed'&&i===1?-1:1
      guards[i].forEach((unit,j)=>{
        unit.x=town.x+sign*pair[j].x
        unit.z=town.z+sign*pair[j].z
      })
    }
    data.fog=updateVision(game)
    data.replay=recordFrom(game,data.fog)
    checkSave(data)
  }
  return {data,towns,guards}
}

function run(map,formation,reverse){
  const {data,towns,guards}=setup(map,formation)
  const {game}=data
  const camps=towns.map((town,i)=>({
    town:point(town),guards:guards[i].map(point),
    bridge:hasRiver(game.settings)?fixed(Math.hypot(Math.max(0,Math.abs(town.x)-5),Math.abs(town.z)-4)):null,
    resources:Object.fromEntries(types.map(type=>{
      const nodes=own(game,-1,type)
      const workers=own(game,town.owner,'villager')
      const nearest=from=>fixed(Math.min(...nodes.map(e=>distance(e,from))))
      return [type,[nearest(town),Math.min(...workers.map(nearest))]]
    })),
    walked:[0,0],seen:null,bridgeEntry:null,attack:null,hit:null
  }))
  const last=guards.map(group=>group.map(({x,z})=>({x,z})))
  let divergence=null
  while(game.winner===null&&game.tick<24000){
    const from=data.replay.orders.length
    decisions(data,reverse)
    for(const {cmd,player,tick} of data.replay.orders.slice(from)){
      if(cmd.type==='attack')camps[seats.indexOf(player)].attack??=tick
    }
    const before=game.entities.filter(e=>e.type==='soldier'&&camps[seats.indexOf(e.owner)].hit===null).map(e=>[e,e.hp])
    step(game)
    data.fog=updateVision(game,data.fog)
    for(const [e,hp] of before)if(e.hp<hp)camps[seats.indexOf(e.owner)].hit??=game.tick
    for(const [i,c] of camps.entries()){
      if(hasRiver(game.settings)&&c.bridgeEntry===null&&own(game,seats[i],'soldier').some(e=>Math.abs(e.z)<4))c.bridgeEntry=game.tick
      if(c.seen!==null)continue
      guards[i].forEach((e,j)=>{
        c.walked[j]+=distance(e,last[i][j])
        last[i][j]={x:e.x,z:e.z}
      })
      if(playerView(game,seats[i],data.fog[seats[i]],false).entities.some(e=>e.owner===seats[1-i]&&!e.remembered))c.seen=game.tick
    }
    if(!divergence)for(const key of ['food','wood','stone','gold','iron']){
      const stock=seats.map(i=>game.players[i][key])
      if(stock[0]!==stock[1]){divergence={tick:game.tick,key,stock};break}
    }
    checkpoint(data)
  }
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,game.tick)),checksum(game))
  for(const c of camps)c.walked=c.walked.map(fixed)
  return {map,formation,reverse,camps,divergence,tick:game.tick,winner:game.winner}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const selected=process.argv.slice(2)
  for(const map of selected.length?selected:Object.keys(maps))for(const formation of formations){
    for(const reverse of [false,true])console.log(JSON.stringify(run(map,formation,reverse)))
  }
}
