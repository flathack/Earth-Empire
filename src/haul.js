import {kernel} from '../web/kernel.js'

// Allocate after visibility and mine checks, which may grow WASM memory.
export function haulSites(sites){
  const ptr=kernel.haul_buffer(sites.length)
  const data=new Float64Array(kernel.memory.buffer,ptr,3*sites.length)
  for(let i=0;i<sites.length;i++){
    const site=sites[i]
    data[3*i]=site.x
    data[3*i+1]=site.z
    data[3*i+2]=site.id
  }
  return data
}
