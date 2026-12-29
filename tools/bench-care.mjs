// Fixed snapshots for comparing the previous per-pair loop with the Rust pulse.
// No AI, pathfinding, rendering or network traffic is timed here.
import assert from 'node:assert/strict'
import {cpus} from 'node:os'
import {heal} from '../src/medicine.js'
import {medicalRank} from '../web/medicine.js'
import {kernel} from '../web/kernel.js'

function scalar(game){
  const centres=game.entities.filter(e=>e.type==='hospital'&&e.hp>0&&!e.buildLeft&&!e.planned)
  if(!centres.length)return
  const ranks=game.players.map(p=>medicalRank(p,'healing'))
  for(const e of game.entities){
    if(e.owner<0||e.hp<=0||e.hp>=e.maxHp||!['villager','soldier','priest','prophet','dog'].includes(e.type))continue
    for(const site of centres){
      if(site.owner!==e.owner)continue
      const hp=kernel.medical_restore(ranks[e.owner],e.hp,e.maxHp,e.x-site.x,e.z-site.z)
      if(hp>e.hp){
        e.hp=hp
        break // The same patient can only receive one pulse per second.
      }
    }
  }
}

function fixture(seats,perSeat,wards){
  const entities=[],players=[]
  for(let owner=0;owner<seats;owner++){
    const tech=Array.from({length:owner%5},(_,i)=>'healing'+(i+1))
    players.push({tech})
    const x=(owner%4-2)*90+.125,z=(Math.floor(owner/4)-1)*90-.375
    for(let i=0;i<wards;i++){
      entities.push({type:'hospital',owner,x:x+12*(i%4),z:z+12*Math.floor(i/4),hp:1000})
    }
    for(let i=0;i<perSeat;i++){
      entities.push({type:i%2?'soldier':'villager',owner,x:x+(i%16)*3-4,z:z+Math.floor(i/16)*3-1,
        hp:10+i%53,maxHp:65})
    }
  }
  return {entities,players}
}

function compare(seats,perSeat,wards){
  const a=fixture(seats,perSeat,wards),b=structuredClone(a)
  const initial=a.entities.map(e=>e.hp)
  const samples=[[],[]]
  const time=(game,fn,k,i)=>{
    for(let n=0;n<initial.length;n++)game.entities[n].hp=initial[n]
    const before=performance.now()
    fn(game)
    const duration=performance.now()-before
    if(i>=30)samples[k].push(duration)
  }
  let healed
  for(let i=0;i<131;i++){
    if(i%2)time(b,heal,1,i)
    time(a,scalar,0,i)
    if(!(i%2))time(b,heal,1,i)
    for(let j=0;j<a.entities.length;j++)assert.equal(a.entities[j].hp,b.entities[j].hp)
    if(!i){
      healed=b.entities.filter((e,j)=>e.hp>initial[j]).length
      assert.ok(healed>0&&healed<seats*perSeat)
      assert.deepEqual(a,b)
    }
  }
  const [scalarMs,rustMs]=samples.map(times=>{
    times.sort((a,b)=>a-b)
    return {median:times[50],p95:times[95]}
  })
  return {seats,units:perSeat*seats,hospitals:wards*seats,healed,scalarMs,rustMs}
}

console.log(JSON.stringify({cpu:cpus()[0].model,node:process.version,samples:101,
  runs:[compare(2,16,1),compare(8,256,1),compare(8,256,16)]},null,2))
