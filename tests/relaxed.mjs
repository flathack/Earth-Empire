import {gunzipSync} from 'node:zlib'
import {createStateReconstructor} from '../web/state-stream.js'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    await page.addInitScript(installPilot)
    await page.addInitScript(()=>{
      window.samples=[]
      const bytes=new WeakMap(),clips=new WeakMap()
      const read=Response.prototype.arrayBuffer
      Response.prototype.arrayBuffer=async function(){
        const data=await read.call(this)
        if(this.url)bytes.set(data,new URL(this.url).pathname)
        return data
      }
      window.AudioContext=class extends AudioContext{
        async decodeAudioData(data){
          const buffer=await super.decodeAudioData(data)
          clips.set(buffer,bytes.get(data))
          return buffer
        }
        createBufferSource(){
          const node=super.createBufferSource(),start=node.start.bind(node)
          node.start=(...args)=>{window.samples.push(clips.get(node.buffer));start(...args)}
          return node
        }
      }
    })
    let game,interval
    const errors=[],times=new Map()
    page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,240))})
    page.on('pageerror',err=>console.log(err.message))
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>{
      const reconstruct=createStateReconstructor()
      socket.on('framereceived',({payload})=>{
        const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
        if(packet.type==='welcome')interval=packet.tickMs
        if(packet.type==='state'){
          game=reconstruct(packet).game
          times.set(game.tick,performance.now())
        }
        if(packet.type==='error')errors.push(packet.message)
      })
    })
    await page.goto(origin+'/?room=pace-'+profile+Date.now()+'&profile='+profile+'&startEpoch=3')
    await page.locator('#status').getByText(/online/).waitFor()
    assert.equal(interval,250)
    await page.keyboard.press('Shift')
    await page.waitForFunction(()=>window.samples.includes('/audio/ambient.ogg'))
    const worker=()=>game.entities.find(e=>e.id===3)
    const tree=game.entities.find(e=>e.type==='tree')
    const tick=game.tick
    await page.evaluate(target=>window.play([{type:'gather',ids:[3],target}]),tree.id)
    const deadline=Date.now()+30000
    while(!(worker()?.load>=2)&&Date.now()<deadline)await page.waitForTimeout(100)
    assert.ok(worker().load>=2)
    const ms=(times.get(game.tick)-times.get(tick))/(game.tick-tick)
    assert.ok(ms>=220&&ms<310,'observed ms per tick '+ms)
    assert.match(await page.locator('#game-time').textContent(),/0.4×/)
    const samples=await page.evaluate(()=>window.samples)
    console.log(profile,{ms,load:worker().load,samples})
    if(process.env.CHECK_EFFECTS)assert.ok(samples.includes('/effects/wood.wav'))
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
