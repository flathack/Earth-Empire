import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(process.env.LITE?45000:15000)
  const errors=[]
  let tickMs
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='welcome')tickMs=packet.tickMs
  }))
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
    const names=new WeakMap(),read=Response.prototype.arrayBuffer
    Response.prototype.arrayBuffer=async function(){
      const data=await read.call(this)
      if(this.url)names.set(data,new URL(this.url).pathname)
      return data
    }
    window.started=[]
    window.stopped=[]
    window.AudioContext=class extends AudioContext{
      createMediaElementSource(media){
        window.track=media
        return super.createMediaElementSource(media)
      }
      async decodeAudioData(data){
        const buffer=await super.decodeAudioData(data)
        names.set(buffer,names.get(data))
        return buffer
      }
      createBufferSource(){
        const source=super.createBufferSource(),start=source.start.bind(source)
        source.start=(...args)=>{window.started.push(names.get(source.buffer));start(...args)}
        const stop=source.stop.bind(source)
        source.stop=(...args)=>{window.stopped.push(names.get(source.buffer));stop(...args)}
        return source
      }
    }
  })
  await page.goto(origin+'/?room=voices-'+Date.now()+'&profile=EE&startEpoch=3'+(process.env.LITE?'&lite=1&fps=1':''))
  await page.locator('#status').getByText(/online/).waitFor()
  const pack=await page.evaluate(()=>fetch('/effects/index.json').then(r=>r.json()))
  if(process.env.CHECK_FLUSSKLANG==='1'){
    assert.equal(tickMs,250)
    assert.deepEqual(pack.tracks,['horizon','flussbogen','huegelland','siege'])
    assert.equal(new Set(Object.values(pack.voices).flat()).size,33)
  }
  const clip=key=>page.waitForFunction(names=>names.some(n=>window.started.includes('/effects/'+n+'.wav')),pack.voices[key])
  await page.click('#idle')
  await clip('villager-1-select')
  await page.mouse.click(755,405,{button:'right'})
  await clip('villager-1-order')
  for(const name of pack.tracks){
    await page.waitForFunction(n=>window.track?.src.endsWith('/'+n+'.mp3')&&window.track.currentTime>.1&&!window.track.paused,name)
    console.log('playing',name)
    await page.evaluate(()=>{window.track.currentTime=window.track.duration-.3})
  }
  await page.waitForFunction(n=>window.track.src.endsWith('/'+n+'.mp3')&&!window.track.paused,pack.tracks[0])
  await page.click('#controls-open')
  if(!await page.locator('#sound-options').evaluate(d=>d.open))await page.click('#sound-options summary')
  await page.locator('#sound-music').press('Home')
  await page.waitForFunction(()=>window.track.paused)
  await page.locator('#sound-music').press('End')
  await page.waitForFunction(()=>!window.track.paused)
  await page.check('#sound-mute')
  await page.waitForFunction(()=>window.track.paused)
  console.log(await page.evaluate(()=>window.started))
  // Exercise the real decoder and mixer without waiting for a full match
  // to unlock every role. Keep partial private packs supported.
  await page.route('**/main.js',route=>route.fulfill({contentType:'text/javascript',body:`
    import {gameAudio} from '/audio.js'
    import {t} from '/language.js'
    localStorage.setItem('earth.audio.v1',JSON.stringify({voice:100,captions:true}))
    window.mixer=gameAudio(t,()=>({x:0,z:0,distance:20,yaw:0}))
    window.hit=(tick,hp)=>mixer.sync({tick,entities:[{owner:0,id:1,x:1,z:0,hp}]},0)
    window.hit(1,100)
  `}))
  await page.reload()
  await page.waitForFunction(()=>!!window.mixer)
  await page.keyboard.press('a')
  await page.waitForFunction(()=>window.track?.currentTime>.1)
  const replies=await page.evaluate(async voices=>{
    const checked=new Set()
    for(const [key,names] of Object.entries(voices)){
      const [type,period,action]=key.split('-')
      for(const name of names){
        const index=window.started.length
        await window.mixer.respond(action,type,[0,1,8,15][period])
        if(window.started[index]!=='/effects/'+name+'.wav')throw Error(key+' '+name)
        checked.add(name)
      }
    }
    const last=window.started.at(-1)
    window.hit(2,90)
    const count=window.started.length
    await window.mixer.respond('select','villager',1)
    return {checked:checked.size,interrupted:window.stopped.at(-1)===last,
      alarm:window.started.some(path=>path?.endsWith('-alarm.ogg')),blocked:window.started.length===count}
  },pack.voices)
  if(pack.tracks.includes('siege'))await page.waitForFunction(()=>window.track.src.endsWith('/siege.mp3')&&window.track.currentTime>0)
  assert.deepEqual(replies,{checked:new Set(Object.values(pack.voices).flat()).size,
    interrupted:true,alarm:true,blocked:true})
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await page.waitForFunction(()=>window.track.paused)
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await page.waitForFunction(()=>!window.track.paused)
  console.log(replies)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
