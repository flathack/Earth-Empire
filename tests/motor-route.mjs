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
  // A new dock rotates diagonally across a previously clear course.
  k.terrain_open_revision(1,2,2,42,4)
  if(k.terrain_motor_path(-47.49,4.78,-46.5,-9)!==0)throw Error('old course')
  const ptr=k.terrain_piers(2)
  new Float64Array(k.memory.buffer,ptr,4).set([-52.65,4.78,-51.5,-1.5])
  k.terrain_prepare_piers()
  const n=k.terrain_motor_path(-47.49,4.78,-46.5,-9,true)
  if(n<1)throw Error('pier detour')
  const detour=Array.from(new Float64Array(k.memory.buffer,k.terrain_waypoints(),2*n))
  // Touch the same WASM buffers for a new coastal game and a legacy save.
  k.terrain_piers(0)
  const house=k.terrain_shore_sites(1)
  new Float64Array(k.memory.buffer,house,5).set([-50.7,-7.9,1.65,0,0])
  for(const guarded of [false,true,false]){
    k.terrain_prepare_piers(false,0,guarded)
    if(k.terrain_motor_path(-47.49,4.78,-47.68,-7.1,true)!==(guarded?-1:0))
      throw Error('shore reservation leaked across rooms')
  }
  const trips=[]
  for(const kind of [0,1,4,5,6])for(let seed=40;seed<=44;seed++){
    k.terrain_open_revision(kind,8,8,seed,4)
    for(let i=0;i<8;i++){
      const proposal=k.terrain_harbor(i)
      if(!proposal)throw Error('missing dock')
      const [x,z,u,v,a,b]=new Float64Array(k.memory.buffer,proposal,6)
      const before=performance.now()
      const sites=k.terrain_piers(1)
      new Float64Array(k.memory.buffer,sites,2).set([x,z])
      k.terrain_prepare_piers()
      let sx=u,sz=v
      for(const [tx,tz,dock] of [[x,z,true],[a,b,false],[x,z,true]]){
        if(k.terrain_motor_service(sx,sz,tx,tz,dock,true)<0)throw Error('pier trip')
        const end=k.terrain_exit()
        ;[sx,sz]=new Float64Array(k.memory.buffer,end,2)
      }
      trips.push({ms:performance.now()-before,sx,sz})
    }
  }
  const width=k.terrain_open_revision(6,8,2,42,4)
  k.terrain_piers(0)
  const routes=[false,true].map(hunter=>{
    k.terrain_prepare_piers(true,hunter)
    const times=[]
    let path
    for(let i=0;i<11;i++){
      const before=performance.now()
      const n=k.terrain_ferry_path(-width*.48,0,-width*.145,0,hunter)
      times.push(performance.now()-before)
      if(n<1)throw Error('missing coastal route')
      const p=Array.from(new Float64Array(k.memory.buffer,k.terrain_waypoints(),2*n))
      if(path&&JSON.stringify(path)!==JSON.stringify(p))throw Error('path cache')
      path=p
    }
    let x=-width*.48,z=0
    for(let j=path.length-2;j>=-2;j-=2){
      const u=j<0?-width*.145:path[j],v=j<0?0:path[j+1]
      if(!k.terrain_ferry_leg(x,z,u,v,hunter))throw Error('unsafe path leg')
      x=u;z=v
    }
    return {path,times}
  })
  // Reserve 256 distinct land foundations on the same large island.
  const town=[]
  for(let z=-512;z<=512&&town.length<1280;z+=12){
    for(let x=-900;x<900&&town.length<1280;x+=12){
      if(k.terrain_site(x,z,1.65))town.push(x,z,1.65,0,0)
    }
  }
  if(town.length!==1280)throw Error('missing land')
  const times=[]
  let path
  for(let i=0;i<11;i++){
    const before=performance.now()
    const base=k.terrain_shore_sites(256)
    new Float64Array(k.memory.buffer,base,town.length).set(town)
    k.terrain_prepare_piers(true,0,true)
    const n=k.terrain_ferry_path(-width*.48,0,-width*.145,0,0)
    times.push(performance.now()-before)
    if(n<1)throw Error('missing guarded route')
    const p=Array.from(new Float64Array(k.memory.buffer,k.terrain_waypoints(),2*n))
    if(path&&JSON.stringify(path)!==JSON.stringify(p))throw Error('unstable guarded route')
    path=p
  }
  return {rows,detour,trips,routes,shore:{times,path}}
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage()
  const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
  await page.goto(origin+'/health')
  await page.evaluate(async()=>{window.sim=(await import('/kernel.js')).kernel})
  const {rows,detour,trips,routes,shore}=await page.evaluate(measure)
  const host=measure(kernel)
  for(const [i,{width,cold,median,path}] of rows.entries()){
    assert.equal(width,[208,2048][i])
    assert.deepEqual(path,host.rows[i].path)
    console.log(browser.version(),{width,turns:path.length/2,cold,median})
  }
  for(const [i,{path,times}] of routes.entries()){
    assert.deepEqual(path,host.routes[i].path)
    const cold=times.shift()
    times.sort((a,b)=>a-b)
    console.log({hull:i?'hunter':'ferry',turns:path.length/2,cold,median:(times[4]+times[5])/2})
  }
  assert.deepEqual(shore.path,host.shore.path)
  const first=shore.times.shift()
  shore.times.sort((a,b)=>a-b)
  console.log({houses:256,turns:shore.path.length/2,first,median:(shore.times[4]+shore.times[5])/2})
  assert.deepEqual(detour,host.detour)
  assert.deepEqual(trips.map(t=>[t.sx,t.sz]),host.trips.map(t=>[t.sx,t.sz]))
  console.log({pierTurns:detour.length/2,continental:trips.length,totalMs:trips.reduce((v,t)=>v+t.ms,0)})
}finally{await browser.close()}
