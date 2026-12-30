import {bakeNear} from './people.js'

self.onmessage=({data:spec})=>{
  const start=performance.now()
  const data=bakeNear(spec)
  data.bakeMs=performance.now()-start
  const buffers=data.attributes.map(([,array])=>array.buffer)
  if(data.index)buffers.push(data.index.buffer)
  self.postMessage(data,buffers)
}
