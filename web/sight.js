import {kernel} from './kernel.js'

// Trace one source with the same WASM mask as the server. Each nonempty
// row is a contiguous interval. Walk down the left and back up the right.
// Return cell edges only, never retain a view into shared scratch memory.
export function sightOutline(x,z,radius,width){
  kernel.vision_begin(false,false)
  kernel.vision_reveal(x,z,radius,width)
  const grid=new Uint8Array(kernel.memory.buffer,kernel.vision_buffer(),10000)
  const left=[],right=[],visible='2'.charCodeAt(0)
  for(let z=0;z<100;z++){
    const row=grid.subarray(z*100,z*100+100)
    const start=row.indexOf(visible)
    if(start<0)continue
    const end=row.lastIndexOf(visible)+1
    left.push([start,z],[start,z+1])
    right.push([end,z],[end,z+1])
  }
  return left.concat(right.reverse())
}
