// Profile separately so timer queries and readback do not affect frame rate.
// wgpu binds one program per river pass, then blits the result to the canvas.
export async function costs({x,z,distance}){
  const gl=document.querySelector('canvas').getContext('webgl2')
  const timer=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  if(!timer)throw Error('Missing GPU timer')
  const {useProgram,drawElementsInstanced}=gl
  const next=()=>new Promise(requestAnimationFrame)
  const queries=[]
  let active,program
  function end(){
    if(active)gl.endQuery(timer.TIME_ELAPSED_EXT)
    active=null
  }
  gl.useProgram=function(p){
    end()
    program=p
    return useProgram.call(gl,p)
  }
  gl.drawElementsInstanced=function(...args){
    if(!active){
      active=gl.createQuery()
      gl.beginQuery(timer.TIME_ELAPSED_EXT,active)
      queries.push({program,query:active,count:0})
    }
    queries.at(-1).count+=args[4]
    return drawElementsInstanced.apply(gl,args)
  }
  const frames=12
  try{
    gl.getParameter(timer.GPU_DISJOINT_EXT)
    for(let i=0;i<frames;i++){
      await next()
      window.draw(x,z,distance,4+i/60)
      end()
    }
  }finally{
    end()
    gl.useProgram=useProgram
    gl.drawElementsInstanced=drawElementsInstanced
  }
  const last=queries.at(-1)?.query
  for(let i=0;last&&i<120&&!gl.getQueryParameter(last,gl.QUERY_RESULT_AVAILABLE);i++)await next()
  try{
    if(!last||queries.length!==4*frames||new Set(queries.map(q=>q.program)).size!==4||
        queries.some((q,i)=>q.program!==queries[i%4].program))
      throw Error('Unexpected pass layout '+queries.length)
    if(!gl.getQueryParameter(last,gl.QUERY_RESULT_AVAILABLE)||gl.getParameter(timer.GPU_DISJOINT_EXT))
      throw Error('GPU timings invalid')
    return Object.fromEntries(['shadow','reflection','opaque','water'].map((key,j)=>{
      const batch=queries.filter((q,i)=>i%4===j)
      const ms=batch.map(q=>gl.getQueryParameter(q.query,gl.QUERY_RESULT)/1e6).sort((a,b)=>a-b)
      return [key,{ms:+ms[5].toFixed(3),submitted:batch[0].count}]
    }))
  }finally{for(const {query} of queries)gl.deleteQuery(query)}
}

// A lossless page capture keeps ANGLE's drawing buffer on the same path as
// the image checks. Black is clear. RG stores a 1-based original instance ID.
export function visibility(rgb,total,submitted){
  if(total>65535||rgb.length%3!==0)throw Error('Invalid instance image')
  const pixels=new Set()
  for(let i=0;i<rgb.length;i+=3){
    const id=rgb[i]+256*rgb[i+1]
    if(rgb[i+2]!==0||id>total)throw Error('Invalid instance colour '+id)
    if(id)pixels.add(id)
  }
  if(!pixels.size||pixels.size>submitted||submitted>total)throw Error('Invalid instance counts')
  return {visible:pixels.size,withoutPixel:submitted-pixels.size,culled:total-submitted}
}
