import {kernel} from '../web/kernel.js'
import {formations} from '../web/formations.js'
import {hasRiver,isGenerated,worldSize} from '../web/terrain-rules.js'
import {shareBridge} from './bridge.js'

// Rows match march::orders. Never coerce malformed network values to zero.
const numeric=value=>Number.isFinite(value)?value:NaN
export function issueMarch(game,units,cmd){
  const settings=game.settings,generated=isGenerated(settings)
  if(generated)worldSize(settings)
  const count=units.length,ptr=kernel.march_members(count)
  if(!ptr)return 'invalid'
  let rows=new Float64Array(kernel.memory.buffer,ptr,10*count)
  for(const [i,e] of units.entries()){
    const moving=e.order?.type==='move',last=e.order?.waypoints?.at(-1)??e.order
    rows.set([e.x,e.z,+moving,last?.x,last?.z,+!!e.order?.guard,
      e.order?.waypoints?.length??0,formations.indexOf(e.formation)],10*i)
  }
  const x=numeric(cmd.x),z=numeric(cmd.z),append=cmd.append===true,explicit=cmd.heading!==undefined
  let angle=explicit?numeric(cmd.heading):0
  if(!explicit&&units.some(e=>e.formation)){
    const delta=kernel.march_delta(x,z,append)
    const [dx,dz]=new Float64Array(kernel.memory.buffer,delta,2)
    angle=Math.atan2(dx,dz)
  }
  const status=kernel.march_orders(x,z,game.movement,hasRiver(settings),generated,
    append,cmd.engage===true,cmd.type==='patrol',explicit,angle,Math.sin(angle),Math.cos(angle))
  if(status<0)return ['position','invalid','queue'][-status-1]

  // Rust has accepted the entire group. Copy before any other WASM call.
  rows=new Float64Array(kernel.memory.buffer,ptr,10*count)
  for(const [index,e] of units.entries()){
    const i=10*index
    const order={type:'move',x:rows[i],z:rows[i+1]}
    if(rows[i+4])order.engage=true
    if(Number.isFinite(rows[i+2]))order.facing=rows[i+2]
    if(Number.isFinite(rows[i+7]))order.lane=rows[i+7]
    if(Number.isFinite(rows[i+8]))order.wideLane=rows[i+8]
    if(Number.isFinite(rows[i+9]))order.laneExit=rows[i+9]
    if(Number.isFinite(rows[i+5]))order.patrol={x:rows[i+5],z:rows[i+6],index,count}
    if(rows[i+3]){
      e.order.waypoints??=[]
      e.order.waypoints.push(order)
    }else{
      delete e.facing
      e.order=order
    }
  }
  if(status&&units.some(e=>e.order?.lane))shareBridge(game.entities,game.movement)
  return null
}
