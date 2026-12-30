import {worldSize,boatPoint,isGenerated,landing,terrainPath} from '../web/terrain-rules.js'
import {lowWord,thirdWord} from '../web/civilizations.js'
import {kernel} from '../web/kernel.js'

// The bridge separates the two navigable reaches. A boat can never round it
// via a land waypoint. Stock and movement arithmetic are shared with WASM.
export const sameReach=(a,b,s)=>isGenerated(s)?!!b&&terrainPath(s,a,b,true)!==null:a.x*b.x>0
const water=({x,z},s)=>Number.isFinite(x)&&Number.isFinite(z)&&boatPoint(s,x,z)
const exit=(dock,s)=>isGenerated(s)?landing(s,dock.x,dock.z):({x:dock.x,z:kernel.dock_exit(dock.z)})

export function marineCommand(boats,cmd,target,s){
  const {type,x,z}=cmd
  if(!boats.every(e=>e.type==='boat'))return 'unit'
  if(type==='unload'){
    if(target?.type!=='dock'||target.buildLeft||!target.hp||target.owner!==boats[0].owner)return 'target'
    if(!boats.every(e=>sameReach(e,exit(target,s),s)))return 'water'
  }else if(type==='gather'){
    if(target?.type!=='fish'||!target.hp)return 'target'
    if(!boats.every(e=>sameReach(e,target,s)))return 'water'
  }else if(type==='move'){
    if(!water(cmd,s)||!boats.every(e=>sameReach(e,cmd,s)))return 'water'
  }else if(type!=='stop')return 'unit'
  for(const boat of boats){
    if(type==='unload')boat.order={type,target:target.id,returning:true}
    if(type==='stop')boat.order=null
    if(type==='move')boat.order={type,x,z}
    if(type==='gather')boat.order={type,target:target.id,returning:boat.load>=kernel.boat_capacity()}
  }
  return null
}

export function sail(boat,to,reach,game){
  const s=game.settings
  const coastal=isGenerated(s)
  let path
  if(coastal){
    const order=boat.order
    if(order.portX!==to.x||order.portZ!==to.z){
      path=terrainPath(s,boat,to,true)
      if(!path)return false
      Object.assign(order,{portX:to.x,portZ:to.z,path})
    }else path=order.path
    if(path.length){to=path.at(-1);reach=0}
  }
  const ferry=game.transport===5&&boat.transport===true
  const level=boat.warRaft?boat.frigateLevel??0:ferry?game.players[boat.owner].ferryLevel??0:boat.level??0
  const civilianMask=boat.transport||boat.warRaft?0:lowWord(game.players[boat.owner]?.civilization?.mask??0)
  const ptr=kernel.boat_step(boat.x,boat.z,to.x,to.z,reach,level,coastal,ferry,!!boat.warRaft,civilianMask,thirdWord(game.players[boat.owner]?.civilization?.mask),!!boat.hunter)
  const [x,z,arrived]=new Float64Array(kernel.memory.buffer,ptr,3)
  if(x!==boat.x||z!==boat.z)boat.facing=Math.atan2(x-boat.x,z-boat.z)
  boat.x=x
  boat.z=z
  if(path?.length){if(arrived)path.pop();return false}
  return arrived
}

// Pass eligible docks in entity order. Rust chooses the nearest reachable
// landing and keeps the selected path. No scan while fishing or on a direct run.
function supplyDocks(game,boat,needed){
  const docks=needed?game.entities.filter(e=>e.type==='dock'&&e.owner===boat.owner&&e.hp&&!e.buildLeft):[]
  const ptr=kernel.fishing_docks(docks.length)
  if(!docks.length)return
  const xy=new Float64Array(kernel.memory.buffer,ptr,docks.length*2)
  for(const [i,dock] of docks.entries()){
    xy[2*i]=dock.x
    xy[2*i+1]=dock.z
  }
}

export function fish(game,boat,byId){
  const order=boat.order
  if(order.type==='move'){
    if(sail(boat,order,0,game))boat.order=null
    return
  }
  const target=byId.get(order.target)
  const kind=!target?.hp?0:order.type==='gather'?1:2
  const player=game.players[boat.owner],mask=player.civilization?.mask
  const coastal=isGenerated(game.settings)
  if(coastal)worldSize(game.settings)
  supplyDocks(game,boat,kind!==2&&(order.returning||!kind&&boat.load))
  const next=order.path?.at(-1)
  const ptr=kernel.fishing_tick(coastal,boat.x,boat.z,boat.level??0,lowWord(mask),thirdWord(mask),
    boat.load,!!order.returning,order.effort??0,kind,target?.x,target?.z,target?.hp,
    order.portX,order.portZ,next?.x,next?.z)
  if(!ptr)throw Error('Missing fishing terrain')
  const [x,z,work,amount,load,stock,flag,count]=new Float64Array(kernel.memory.buffer,ptr,8)
  // Port and stack must precede the first effort field in a replay.
  if(count===-2)order.path.pop()
  if(count>=0){
    const points=new Float64Array(kernel.memory.buffer,ptr+64,2+2*count)
    const path=Array.from({length:count},(_,i)=>({x:points[2*i+2],z:points[2*i+3]}))
    Object.assign(order,{portX:points[0],portZ:points[1],path})
  }
  if(x!==boat.x||z!==boat.z)boat.facing=Math.atan2(x-boat.x,z-boat.z)
  boat.x=x
  boat.z=z
  if(work===1)boat.order=null
  if(work===2){
    order.effort=amount
    order.returning=!!flag
    boat.load=load
    target.hp=stock
  }
  if(work===3){
    player.food+=amount
    boat.load=0
    order.returning=false
    if(!flag)boat.order=null
  }
}
