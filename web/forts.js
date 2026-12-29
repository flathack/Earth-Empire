import {kernel} from './kernel.js'

export const fortKinds=['wall','gate','tower']
export const fortLatest=kernel.fort_latest()
export const kindId=kind=>fortKinds.indexOf(kind)+1

// Project values until the comparison matches are available. Every consumer
// receives the revision stored in game.forts so old saves stay reproducible.
export function fortSupported(revision){
  return Number.isInteger(revision)&&revision>0&&revision<=0xffffffff&&!!kernel.fort_supported(revision)
}
export function fortSpec(kind,revision=fortLatest){
  if(!fortKinds.includes(kind)||!fortSupported(revision))return null
  const id=kindId(kind),stone=kernel.fort_price(revision,id,2),wood=kernel.fort_price(revision,id,1)
  const price={}
  if(stone)price.stone=stone
  if(wood)price.wood=wood
  return {...price,ticks:kernel.fort_ticks(revision,id),hp:kernel.fort_hp(revision,id,0)}
}
export function fortCosts(kind,revision=fortLatest){
  const spec=fortSpec(kind,revision)
  if(!spec)return null
  const {ticks,hp,...price}=spec
  return price
}
export const forts=Object.fromEntries(fortKinds.map(kind=>[kind,fortSpec(kind)]))
export const isFort=kind=>fortKinds.includes(kind)
export const fortAvailable=(kind,epoch,revision=fortLatest)=>
  isFort(kind)&&fortSupported(revision)&&!!kernel.fort_available(revision,kindId(kind),epoch)
export const fortSight=(kind,extra=0,revision=fortLatest)=>
  !isFort(kind)||!fortSupported(revision)?0:kernel.fort_sight(revision,kindId(kind),extra)
export const fortHealth=(kind,upgradePercent=0,revision=fortLatest)=>
  !isFort(kind)||!fortSupported(revision)?0:kernel.fort_hp(revision,kindId(kind),upgradePercent)
export const fortRefund=(kind,cost,left,total,revision=fortLatest)=>
  !isFort(kind)||!fortSupported(revision)?0:kernel.fort_refund(revision,cost,left,total)
export const fortTowerRange=(revision=fortLatest)=>fortSupported(revision)?kernel.tower_range(revision):0
export const fortIshtar=(base,tournament,revision=fortLatest)=>
  fortSupported(revision)?kernel.fort_ishtar(revision,base,tournament):base
export const fortScale=(hp,previous,next,revision=fortLatest)=>
  fortSupported(revision)?kernel.fort_scale(revision,hp,previous,next):hp
export function wallLine(a,b){
  if(![a.x,a.z,b.x,b.z].every(Number.isFinite))return []
  const n=kernel.wall_count(b.x-a.x,b.z-a.z)
  return Array.from({length:n},(_,i)=>({
    x:kernel.wall_axis(a.x,b.x,i,n),z:kernel.wall_axis(a.z,b.z,i,n)
  }))
}
