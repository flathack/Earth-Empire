import {catalogue} from './army.js'
import {footprint} from './construction.js'
import {kernel} from './kernel.js'
import {hasRiver,isGenerated,worldSize} from './terrain-rules.js'

export const isTower=e=>e?.type==='soldier'&&(e.unit==='siege-tower'||e.unit==='heavy-siege-tower')
export const towerCapacity=e=>kernel.siege_tower_capacity(isTower(e)?e.unit==='siege-tower'?103:308:0)
export function towerPassenger(game,unit){
  if(!unit?.hp||unit.affliction||unit.passengers||unit.transport)return false
  if(unit.type==='villager')return true
  if(unit.type!=='soldier')return false
  const {byId,list,range}=catalogue(game.settings.profile)
  const type=byId.get(unit.unit)
  return list.includes(type)||range.includes(type)&&type.population===1
}

export function towerBlocks(game,tower){
  const ptr=kernel.terrain_blocks(game.entities.length)
  const blocks=new Float64Array(kernel.memory.buffer,ptr,3*game.entities.length)
  let i=0
  for(const e of game.entities){
    if(!e.hp||e.id===tower.id||e.planned&&e.owner!==tower.owner)continue
    blocks[i++]=e.x
    blocks[i++]=e.z
    blocks[i++]=e.type==='wall'&&!e.buildLeft&&!e.planned?-footprint(e):footprint(e)
  }
  return i/3
}

function plan(game,tower,point,n){
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.z)||!isTower(tower))return null
  const s=game.settings
  worldSize(s)
  const count=towerBlocks(game,tower)
  const out=kernel.tower_landing(tower.x,tower.z,point.x,point.z,n,hasRiver(s),isGenerated(s),count)
  if(!out)return null
  const rows=new Float64Array(kernel.memory.buffer,out,n*2)
  return Array.from({length:n},(_,j)=>({x:rows[2*j],z:rows[2*j+1]}))
}
export const towerNear=(game,tower,unit)=>!!plan(game,tower,unit,0)
export function towerPlaces(game,tower,point){
  const n=tower?.passengers?.length
  return n&&!tower.order&&n<=towerCapacity(tower)?plan(game,tower,point,n):null
}
