import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'

const native=execFileSync('cargo',['run','--locked','--quiet','--release','-p','earth-sim','--example','maps'],
  {encoding:'utf8'}).trim().split('\n').map(line=>JSON.parse(line))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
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
    {encoding:'utf8',maxBuffer:16*1024*1024}).trim().split('\n').map(line=>JSON.parse(line))
  const samples=await page.evaluate(async()=>{
    const {instance}=await WebAssembly.instantiateStreaming(fetch('/earth_sim.wasm'))
    const {terrain_open:open,terrain_height:height,terrain_start:start,terrain_climate:climate}=instance.exports
    const rows=[]
    for(let kind=0;kind<7;kind++)for(let size=0;size<6;size++){
      for(const [seats,seed] of [[1,0],[2,42],[8,0xffffffff]]){
        const width=open(kind,size,seats,seed),row=[width,climate()]
        for(let p=0;p<seats;p++)row.push(start(p,0),start(p,1))
        for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++)row.push(height(i*width/16,j*width/16))
        const len=instance.exports.terrain_rows()
        row.push(...new Float64Array(instance.exports.memory.buffer,instance.exports.terrain_ptr(),len))
        rows.push(row)
      }
    }
    if(open(7,0,2,0)!==0||instance.exports.terrain_rows()!==0||!Number.isNaN(height(0,0))||!Number.isNaN(start(0,0)))
      throw Error('Rejected map retained previous terrain')
    return rows
  })
  assert.equal(samples.length,126)
  for(const [index,row] of samples.entries())assert.deepEqual(row,terrain[index],'terrain '+index)
  console.log('126 terrain layouts with 36,414 heights and all spawns match native Rust')
}finally{await browser.close()}
