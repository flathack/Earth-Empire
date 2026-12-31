import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createGame} from '../src/sim.js'

const native=execFileSync('cargo',['run','--locked','--quiet','--release','-p','earth-sim','--example','maps'],
  {encoding:'utf8'}).trim().split('\n').map(line=>JSON.parse(line))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU==='1'?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader']})
try{
  const page=await browser.newPage()
  await page.goto(new URL('/health',process.env.EARTH_URL||'http://127.0.0.1:8080').href)
  const actual=await page.evaluate(async()=>{
    const response=await fetch('/earth_sim.wasm')
    if(response.headers.get('Content-Type')!=='application/wasm')throw Error('Incorrect WASM MIME type')
    const {instance}=await WebAssembly.instantiateStreaming(response)
    const {generate,rows_ptr,memory}=instance.exports
    const {fishing_boat}=instance.exports
    if(fishing_boat(1,0,0)||fishing_boat(14,0,0)!==108||fishing_boat(8,0,2)!==365||
      fishing_boat(15,0,4)||fishing_boat(15,1,4)!==332)throw Error("Fishing upgrade chain")
    const {deer_health,deer_meat,deer_spoiled,deer_stride}=instance.exports
    if(deer_health()!==12||deer_meat(0)!==120||deer_meat(1)!==24||
      deer_spoiled(1199)||!deer_spoiled(1200)||deer_stride(40,0)!==.06||deer_stride(100,0)!==-.06)
      throw Error('Unexpected hunting rules')
    for(const args of [[0,0,0],[9,1,1],[1,2,0],[2,0,1]]){
      if(generate(...args)!==0)throw Error('Invalid map accepted')
    }
    const maps=[]
    for(let seats=1;seats<=8;seats++)for(const seed of [null,0,42,0xffffffff]){
      const len=generate(seats,Number(seed!==null),seed??0)
      maps.push(Array.from(new Float64Array(memory.buffer,rows_ptr(),len)))
    }
    return maps
  })
  assert.equal(actual.length,32)
  assert.equal(native.length,actual.length)
  for(const [index,rows] of actual.entries()){
    const seats=Math.floor(index/4)+1,seed=[undefined,0,42,0xffffffff][index%4]
    const context='tick 0, seats '+seats+', seed '+(seed??'river')
    assert.deepEqual(rows,native[index],context)
    for(const profile of ['EE','AoC']){
      const game=createGame(seats,seed===undefined?{profile}:{profile,mapType:'plains',seed})
      const [version,generator,state,count]=rows
      assert.equal(version,1)
      assert.equal(count,seats)
      assert.deepEqual(game.mapGenerator,seed===undefined?undefined:{version:generator,state},context)
      assert.equal(game.entities.length,(rows.length-4)/3,context)
      for(const [i,e] of game.entities.entries()){
        const [kind,x,z]=rows.slice(4+3*i,7+3*i)
        const type=['stone','iron','gold','tree','town','barracks','villager','soldier','berries','deer','fish'][kind]
        assert.deepEqual([e.type,e.x,e.z],[type,x,z],context+', '+profile+', entity '+i)
      }
    }
  }
  console.log('Tick 0: 32 native maps match Docker WASM in Chromium and 64 server starts across EE and AoC')
  const terrain=execFileSync('cargo',['run','--locked','--quiet','--release','-p','earth-sim','--example','terrain'],
    {encoding:'utf8',maxBuffer:64*1024*1024}).trim().split('\n').map(line=>JSON.parse(line))
  const nativeClimates=terrain.pop()
  const {samples,climates,revision,sizeCount}=await page.evaluate(async()=>{
    const {kernel:k}=await import('/kernel.js')
    const {worldSize}=await import('/terrain-rules.js')
    const {checkSite}=await import('/construction.js')
    const types=['stone','iron','gold','tree','town','barracks','villager','soldier','berries','deer','fish']
    const rows=[]
    const sizeCount=k.terrain_size_count()
    for(let kind=0;kind<7;kind++)for(let size=0;size<sizeCount;size++){
      for(const [seats,seed] of [[1,0],[2,42],[8,0xffffffff]]){
        const settings={mapType:'generated',terrainKind:kind,mapSize:size,mapPlayers:seats,seed,terrainVersion:k.terrain_version()}
        const width=worldSize(settings),climate=k.terrain_climate()
        const len=k.terrain_rows()
        const spawns=Array.from(new Float64Array(k.memory.buffer,k.terrain_ptr(),len))
        const entities=[]
        for(let i=0;i<spawns.length;i+=3){
          const id=spawns[i],owner=id>=4&&id<=7?Math.floor(i/72):-1
          entities.push({type:types[id],owner,x:spawns[i+1],z:spawns[i+2],hp:1})
        }
        const starts=[],ports=[],heights=[],sites=[]
        for(let p=0;p<seats;p++){
          starts.push([k.terrain_start(p,0),k.terrain_start(p,1)])
          const ptr=k.terrain_harbor(p)
          const coords=ptr?Array.from(new Float64Array(k.memory.buffer,ptr,6)):null
          ports.push(coords?[coords.slice(0,2),coords.slice(2,4),coords.slice(4)]:null)
        }
        for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){
          const x=i*width/16,z=j*width/16
          heights.push(k.terrain_height(x,z))
          if(i<8&&j<8){
            const at={x:x+width*.37/16,z:z+width*.63/16}
            const {error}=checkSite(entities,0,'house',at,settings)
            sites.push(!error?2:error==='occupied'?1:0)
          }
        }
        rows.push({kind,size,seats,seed,width,climate,starts,heights,sites,ports,spawns})
      }
    }
    const climates=Array.from({length:1024},(_,seed)=>{
      if(!k.terrain_open(0,0,2,seed))throw Error('Rejected climate sample '+seed)
      return k.terrain_climate()
    })
    if(k.terrain_open(7,0,2,0)!==0||k.terrain_rows()!==0||!Number.isNaN(k.terrain_height(0,0))||!Number.isNaN(k.terrain_start(0,0)))
      throw Error('Rejected map retained previous terrain')
    return {samples:rows,climates,sizeCount,revision:k.terrain_version()}
  })
  assert.equal(revision,4)
  assert.deepEqual(climates,nativeClimates)
  const climateCounts=[0,1,2].map(zone=>climates.filter(c=>c===zone).length)
  assert.equal(climateCounts.reduce((a,b)=>a+b),1024)
  assert.ok(climateCounts.every(count=>count>0))
  assert.ok(sizeCount>=9)
  assert.equal(samples.length,7*sizeCount*3)
  assert.equal(samples.filter(row=>row.size===8&&row.width===2048).length,21)
  assert.equal(terrain.length,samples.length)
  const report=new Map()
  let maxPortDeltaM=0
  for(const [index,row] of samples.entries()){
    const {kind,size,seats,seed,climate,heights,sites,spawns}=row
    const context=JSON.stringify({kind,size,seats,seed})
    const {ports:nativePorts,...expected}=terrain[index]
    const {ports,...actual}=row
    assert.deepEqual(actual,expected,context)
    // The native and WASM hypot implementations can differ by one ULP
    // along the shoreline ray. Only port geometry permits roundoff.
    assert.equal(ports.length,nativePorts.length,context)
    for(const [seat,port] of ports.entries()){
      const nativePort=nativePorts[seat]
      assert.equal(!!port,!!nativePort,context)
      if(!port)continue
      for(const [i,n] of port.flat().entries()){
        const delta=Math.abs(n-nativePort.flat()[i])
        assert.ok(delta<=1e-10,context+', harbor '+seat+', coordinate '+i+', delta '+delta)
        maxPortDeltaM=Math.max(maxPortDeltaM,delta)
      }
    }
    const inland=kind===2||kind===3
    assert.equal(ports.filter(Boolean).length,inland?0:seats,context)
    assert.ok(sites.includes(2),context)
    const group=kind+'-'+(size<6?'0-5':size<8?'6-7':size)
    if(!report.has(group))report.set(group,{
      kind,firstSize:size,maps:0,climates:[0,0,0],starts:0,harbors:0,
      minHeightM:Infinity,maxHeightM:-Infinity,heightSamples:0,submerged:0,
      houseSamples:0,terrainSuitable:0,freeHouseSites:0,
      resources:{stone:0,iron:0,gold:0,tree:0,berries:0,deer:0,fish:0}
    })
    const stats=report.get(group)
    stats.maps++
    stats.climates[climate]++
    stats.starts+=seats
    stats.harbors+=ports.filter(Boolean).length
    stats.heightSamples+=heights.length
    stats.minHeightM=Math.min(stats.minHeightM,...heights)
    stats.maxHeightM=Math.max(stats.maxHeightM,...heights)
    stats.submerged+=heights.filter(h=>h<0).length
    stats.houseSamples+=sites.length
    stats.terrainSuitable+=sites.filter(Boolean).length
    stats.freeHouseSites+=sites.filter(value=>value===2).length
    const kinds=['stone','iron','gold','tree',null,null,null,null,'berries','deer','fish']
    for(let i=0;i<spawns.length;i+=3){
      const resource=kinds[spawns[i]]
      if(resource)stats.resources[resource]++
    }
  }
  await mkdir('build',{recursive:true})
  const summary={revision,climateSeeds:climates.length,climateCounts,maxPortDeltaM,groups:[...report.values()]}
  await writeFile('build/terrain66.json',JSON.stringify(summary,null,2)+'\n')
  const sum=key=>summary.groups.reduce((n,group)=>n+group[key],0)
  console.log(samples.length,'layouts match native Rust, including',sum('heightSamples'),'heights,',
    sum('houseSamples'),'house sites,',sum('starts'),'harbor checks and every spawn',climateCounts)
}finally{await browser.close()}
