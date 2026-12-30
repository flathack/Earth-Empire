import {kernel} from './kernel.js'
import {kindId} from './forts.js'

// Purely visual orientation for fortifications. Free world positions remain
// the only stored data; facing is derived from neighbouring wall centres.
const WALL_LINK=2.2
const FORT_LINK=3.6
const HALF_PI=Math.PI/2

function normalise(angle){
  // An axis and its opposite describe the same wall direction. Keeping the
  // angle in [-π/2, π/2) avoids half-turn flips between adjacent pieces.
  let value=(angle+HALF_PI)%Math.PI
  if(value<0)value+=Math.PI
  return value-HALF_PI
}

export function lineFacing(a,b){
  const dx=b.x-a.x,dz=b.z-a.z
  if(!Number.isFinite(dx)||!Number.isFinite(dz)||dx===0&&dz===0)return 0
  return normalise(Math.atan2(-dz,dx))
}

function neighbours(entity,entities,limit,piers=false){
  if(!entity||!Array.isArray(entities))return []
  const close=[]
  for(const other of entities){
    if(!other||other===entity||other.owner!==entity.owner||
      other.planned||other.hp!==undefined&&other.hp<=0||
      entity.id!==undefined&&other.id===entity.id)continue
    if(piers?other.type!=='gate'&&other.type!=='tower':other.type!=='wall')continue
    const d=Math.hypot(other.x-entity.x,other.z-entity.z)
    if(!Number.isFinite(d)||d<=1e-6||d>limit)continue
    if(!piers||kernel.wall_joint(kindId(other.type),d,0))close.push({other,d})
  }
  return close.sort((a,b)=>a.d-b.d||(a.other.id??0)-(b.other.id??0))
}

function fromNeighbours(entity,close,fallback){
  if(!close.length)return fallback
  if(close.length===1)return lineFacing(entity,close[0].other)
  let best
  for(let i=0;i<close.length;i++)for(let j=i+1;j<close.length;j++){
    const a=close[i],b=close[j]
    const dot=((a.other.x-entity.x)*(b.other.x-entity.x)+
      (a.other.z-entity.z)*(b.other.z-entity.z))/(a.d*b.d)
    if(!best||dot<best.dot)best={a,b,dot}
  }
  // A straight run has neighbours on opposite sides. At a sharp corner use
  // the nearest edge direction instead of the diagonal between both arms.
  if(best&&best.dot<-.5)return lineFacing(best.a.other,best.b.other)
  return lineFacing(entity,close[0].other)
}

export function wallFacing(entity,entities,fallback=0){
  const walls=neighbours(entity,entities,WALL_LINK)
  // After conversion or a breach a single wall may touch only a gate
  // or tower. A fresh client has no cached rotation to fall back on.
  return fromNeighbours(entity,walls.length?walls:neighbours(entity,entities,FORT_LINK,true),fallback)
}

export function fortFacing(kind,entity,entities,fallback=0){
  if(kind==='wall')return wallFacing(entity,entities,fallback)
  if(kind!=='gate'&&kind!=='tower')return 0
  return fromNeighbours(entity,neighbours(entity,entities,FORT_LINK),fallback)
}
