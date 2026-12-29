import {kernel} from './kernel.js'

// Project values until the comparison matches are available.
export const forts={
  wall:{stone:15,ticks:35,hp:450},
  gate:{stone:60,wood:30,ticks:90,hp:750},
  tower:{stone:100,wood:75,ticks:140,hp:900}
}
export const isFort=kind=>Object.hasOwn(forts,kind)
export const fortAvailable=(kind,epoch)=>kernel.fort_available(Object.keys(forts).indexOf(kind)+1,epoch)
export function wallLine(a,b){
  if(![a.x,a.z,b.x,b.z].every(Number.isFinite))return []
  const n=kernel.wall_count(b.x-a.x,b.z-a.z)
  return Array.from({length:n},(_,i)=>({
    x:kernel.wall_axis(a.x,b.x,i,n),z:kernel.wall_axis(a.z,b.z,i,n)
  }))
}
