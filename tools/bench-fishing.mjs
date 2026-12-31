// Fixed continental simulation workload. Skip construction and training,
// but validate the docks and send the usual gather orders to each pair.
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {checkSite} from '../web/construction.js'
import {boatPoint} from '../web/terrain-rules.js'
import {kernel} from '../web/kernel.js'
import {supplyPiers} from '../web/shore-sites.js'

const game=createGame(8,{profile:'EE',mapType:'generated',terrainKind:1,mapSize:8,
  seed:42,startEpoch:13,stock:'deathmatch'})
if(process.argv.includes('--legacy'))game.fishing=6
const schools=game.entities.filter(e=>e.type==='fish').slice(0,8)
assert.equal(schools.length,8)
function near(school,r,check){
  for(let i=0;i<64;i++){
    const angle=i*Math.PI/32
    const site={x:school.x+r*Math.cos(angle),z:school.z+r*Math.sin(angle)}
    if(check(site))return site
  }
}
function fleet(school,owner){
  let site
  for(let r=6;r<=50&&!site;r++)site=near(school,r,p=>
    !checkSite(game.entities,owner,'dock',p,game.settings).error)
  assert.ok(site,'dock '+owner)
  const dock={...site,id:game.nextId++,owner,type:'dock',hp:1000,maxHp:1000,queue:[],buildLeft:0}
  game.entities.push(dock)
  supplyPiers(game,owner)
  const boats=[]
  for(const r of [12,18]){
    const p=near(school,r,({x,z})=>boatPoint(game.settings,x,z)&&
      kernel.terrain_motor_service(x,z,school.x,school.z,false,true)>=0&&
      kernel.terrain_motor_service(x,z,x,z,false,true)===0)
    assert.ok(p,'water '+owner)
    boats.push({...p,id:game.nextId++,type:'boat',owner,level:0,hp:100,maxHp:100,load:0,order:null})
  }
  game.entities.push(...boats)
  assert.equal(command(game,owner,{type:'gather',target:school.id,ids:boats.map(e=>e.id)}),null)
  return boats
}
const ships=schools.map(fleet)
let gap=Infinity
const food=game.players.map(p=>p.food)
const samples=[]
for(let i=0;i<550;i++){
  const start=performance.now()
  step(game)
  if(i>=50)samples.push(performance.now()-start)
  for(const [a,b] of ships)gap=Math.min(gap,Math.hypot(a.x-b.x,a.z-b.z))
}
samples.sort((a,b)=>a-b)
const deliveries=game.players.map((p,i)=>p.food-food[i])
console.log({revision:game.fishing,entities:game.entities.length,deliveries,gap,
  medianMs:samples[250],p95Ms:samples[474],maxMs:samples.at(-1)})
if(game.fishing>=7)assert.ok(gap>=3.32-1e-8)
assert.ok(deliveries.every(n=>n>0))
