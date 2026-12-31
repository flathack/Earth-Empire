import {shipContact} from './ship-contact.js'
import {isGenerated,worldSize,hasRiver} from '../web/terrain-rules.js'
import {supplyPiers} from '../web/shore-sites.js'
import {footprint} from '../web/construction.js'
import {kernel} from '../web/kernel.js'
import {resources} from '../web/tribute.js'

// Synchronous scratch space in production::orders. Read the entire receipt
// before any further kernel call can reuse the buffer.
function prepare(player,price){
  const data=new Float64Array(kernel.memory.buffer,kernel.order_buffer(),10)
  for(const [i,key] of resources.entries()){
    data[i]=player[key]
    data[i+5]=price[key]??0
  }
  return data
}

function settle(player,data){
  for(const [i,key] of resources.entries())player[key]=data[i]
}

export function enqueue(player,queue,slot,entry,price,{batch=false,unique=false,places=0,free=0,details}={}){
  const data=prepare(player,price)
  const count=kernel.order_purchase(queue.length,batch,unique,places,free,player.metallurgy===1)
  if(!count)return 'resources'
  const jobs=Array.from({length:count},(_,i)=>{
    const job={...entry}
    if(data[5+i])job.metalShift=data[5+i]
    // Replay hashes include key order. Training metadata follows the shift.
    return Object.assign(job,details)
  })
  settle(player,data)
  queue.splice(slot,0,...jobs)
  return null
}

export function refund(player,queue,index,cmd,price){
  if(!price)return 'invalid'
  const job=queue[index],legacy=cmd.type==='cancel'
  const data=prepare(player,price)
  const slot=kernel.order_refund(job.metalShift??0,queue.length,legacy?queue.length:cmd.length,
    index,legacy||(job.unit??null)===cmd.unit)
  if(slot<0)return slot===-1?'site':'invalid'
  settle(player,data)
  queue.splice(slot,1)
  return null
}

// Input tags and completion codes from production::completion. Keep string
// names in saves. A missing catalogue entry must never create a free unit.
const jobs=new Map([['villager',1],['soldier',1],['priest',1],['prophet',1],
  ['boat',2],['transport',3],['warRaft',4],['hunter',4],['hunterRefit',11],['advance',6],['refit',7],
  ['ferryRefit',8],['frigateRefit',9],['upgrade',10]])
export const finish={land:1,ship:2,research:3,age:4,fishing:5,ferry:6,fleet:7,upgrade:8,hunter:9}

function resolve(game,site,tag,moves,worker){
  const generated=isGenerated(game.settings)
  if(generated)worldSize(game.settings)
  // Complete visibility queries before taking a view of growable WASM memory.
  const contact=tag>=2&&game.shoreSites>=7&&shipContact(game,site.owner)
  const entities=contact?game.entities.filter(e=>e.type==='boat'&&e.hp&&contact(e)):game.entities
  // Allocate before reading memory.buffer because growing the obstacle list can detach it.
  const ptr=kernel.exit_blocks(entities.length)
  const rows=new Float64Array(kernel.memory.buffer,ptr,3*entities.length)
  const hunter=tag===4&&game.submarines>=3&&site.type==='navalYard'
  const ocean=hunter&&game.submarines===4
  let n=0
  for(const e of entities){
    if(!e.hp||e===worker)continue
    if(tag>=2?e.type!=='boat':e.planned&&e.owner!==site.owner)continue
    const point=moves?.get(e)??e
    rows[n++]=point.x
    rows[n++]=point.z
    rows[n++]=tag>=2?kernel.launch_reserve(game.shoreSites??0,e.owner===site.owner,ocean,
      !!(e.transport||e.warRaft),!!e.hunter,!!e.ocean):footprint(e)
  }
  if(hunter||tag===3&&game.transport===6||tag===4&&game.navy===3&&site.type==='dock'){
    supplyPiers(game,site.owner,site,true,ocean?2:hunter)
    return kernel.production_tick(ocean?16:hunter?15:14,1,site.x,site.z,footprint(site),false,true,n/3)
  }
  const motor=tag===2&&generated&&game.fishing>=3&&kernel.fishing_lane(game.fishing,game.players[site.owner].boatLevel??0)
  if(motor&&game.fishing>=5)supplyPiers(game,site.owner)
  return kernel.production_tick(motor?(game.fishing>=5?13:12):tag,1,site.x,site.z,footprint(site),hasRiver(game.settings),generated,n/3)
}

export function exitPoint(){
  const [x,z]=new Float64Array(kernel.memory.buffer,kernel.exit_point(),2)
  return {x,z}
}

export function relocate(game,site,moves,worker){
  // Worker bearings retain host trigonometry for exact replay of old saves.
  const offset=Math.atan2(worker.z-site.z,worker.x-site.x)
  const angles=new Float64Array(kernel.memory.buffer,kernel.exit_angles(),48)
  for(let i=0;i<24;i++){
    const angle=offset+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/12
    angles[i*2]=Math.cos(angle)
    angles[i*2+1]=Math.sin(angle)
  }
  return resolve(game,site,0,moves,worker)?exitPoint():null
}

export function complete(game,site,job,research){
  if(job.left>1){
    job.left=kernel.production_left(job.left,false)
    return 0
  }
  const tag=research?5:jobs.get(job.kind)
  if(!tag)throw Error('Unknown production order')
  const result=tag<=4?resolve(game,site,tag):kernel.production_tick(tag,1,0,0,0,false,false,0)
  if(result<=0){
    job.left=-result
    return 0
  }
  job.left=0
  site.queue.shift()
  return result
}
