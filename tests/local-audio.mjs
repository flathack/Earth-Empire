import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
    const names=new WeakMap(),read=Response.prototype.arrayBuffer
    Response.prototype.arrayBuffer=async function(){
      const data=await read.call(this)
      if(this.url)names.set(data,new URL(this.url).pathname)
      return data
    }
    window.started=[]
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
        return source
      }
    }
  })
  await page.goto(origin+'/?room=voices-'+Date.now()+'&profile=EE&startEpoch=3')
  await page.locator('#status').getByText(/online/).waitFor()
  const pack=await page.evaluate(()=>fetch('/effects/index.json').then(r=>r.json()))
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
  assert.deepEqual(errors,[])
}finally{await browser.close()}
