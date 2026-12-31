import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {kernel} from '../web/kernel.js'

// Identical WASM route on the host and in a fresh browser instance.
// Exercise a cold and warm cache on either side of the tournament island.
function measure(k=window.sim){
  if(k.terrain_open_revision(1,2,2,42,4)!==208)throw Error('map')
  if(!k.terrain_segment(-4,-49,6,-49,true)||k.terrain_motor_path(-4,-49,6,-49)!==-1)
    throw Error('bow clearance')
  const rows=[]
  for(const size of [2,8]){
    const width=k.terrain_open_revision(6,size,2,42,4)
    const start=-width*.48,end=-width*.145
    const timings=[]
    let path
    for(let i=0;i<11;i++){
      const before=performance.now()
      const n=k.terrain_motor_path(start,0,end,0)
      timings.push(performance.now()-before)
      if(n<1)throw Error('expected island detour')
      const points=Array.from(new Float64Array(k.memory.buffer,k.terrain_waypoints(),2*n))
      if(path&&(points.length!==path.length||points.some((v,j)=>v!==path[j])))throw Error('cache')
      path=points
    }
    for(let j=0;j<path.length;j+=2){
      if(!k.terrain_surface(path[j],path[j+1],1.66,true))throw Error('turn clearance')
    }
    const cold=timings.shift()
    timings.sort((a,b)=>a-b)
    rows.push({width,cold,median:(timings[4]+timings[5])/2,path})
  }
  return rows
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage()
  const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
  await page.goto(origin+'/health')
  await page.evaluate(async()=>{window.sim=(await import('/kernel.js')).kernel})
  const rows=await page.evaluate(measure)
  const host=measure(kernel)
  for(const [i,{width,cold,median,path}] of rows.entries()){
    assert.equal(width,[208,2048][i])
    assert.deepEqual(path,host[i].path)
    console.log(browser.version(),{width,turns:path.length/2,cold,median})
  }
}finally{await browser.close()}
