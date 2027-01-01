import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/sound'
await mkdir(dir,{recursive:true})
const lite=process.env.LITE==='1'
const graphics=lite?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface']
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:[...graphics,'--disable-gpu-compositing',
    '--autoplay-policy=user-gesture-required']})
async function run(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(lite?30000:12000)
  const errors=[],assets=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('response',response=>{
    if(response.url().includes('/audio/'))assets.push([new URL(response.url()).pathname,response.status()])
  })
  await page.addInitScript(()=>{
    window.starts=[]
    window.AudioContext=class extends AudioContext{
      constructor(){
        super()
        window.probe=this
      }
      createDynamicsCompressor(){
        const compressor=super.createDynamicsCompressor()
        const analyser=this.createAnalyser()
        compressor.connect(analyser)
        window.level=()=>{
          const data=new Float32Array(analyser.fftSize)
          analyser.getFloatTimeDomainData(data)
          return Math.sqrt(data.reduce((n,x)=>n+x*x,0)/data.length)
        }
        return compressor
      }
      createBufferSource(){
        const source=super.createBufferSource(),start=source.start.bind(source)
        source.start=(...args)=>{window.starts.push(source.buffer.duration);start(...args)}
        return source
      }
    }
  })
  // Exercise the local instrument fallback independently of the bundled playlist.
  await page.route('**/effects/index.json',route=>route.fulfill({json:[]}))
  const online=()=>page.waitForFunction(()=>document.querySelector('#name').textContent.length>0&&
    document.querySelector('#actions button'))
  const open=async()=>{
    await page.click('#controls-open')
    if(!await page.locator('#sound-options').evaluate(d=>d.open))await page.click('#sound-options summary')
  }
  await page.goto(origin+'/?room=sound-'+lang+'-'+Date.now()+'&profile=EE&startEpoch=3&lang='+lang+(lite?'&lite=1&fps=0.25':''))
  await online()
  assert.equal(await page.evaluate(()=>!!window.probe),false)
  await open()
  await page.waitForFunction(()=>window.probe?.state==='running'&&window.level()>.001)
  assert.deepEqual(await page.evaluate(()=>window.starts.slice(0,2)),[24,7])
  await page.check('#sound-captions')
  await page.locator('#sound-music').press('Home')
  // A slow software frame can outlast the two-second preview. Read the
  // real DOM after the game's click handler, before the next timer fires.
  await page.locator('#sound-test').evaluate(button=>{
    button.addEventListener('click',()=>{
      window.previewAtClick=document.querySelector('#sound-preview').innerText
    },{once:true})
  })
  await page.click('#sound-test')
  await page.waitForFunction(()=>window.starts.length>2)
  assert.equal(await page.evaluate(()=>window.previewAtClick),lang==='de'?'Gebäude fertig.':'Building complete.')
  await page.screenshot({path:dir+'/'+lang+'.jpg',quality:90})
  const rms=await page.evaluate(()=>window.level())
  await page.locator('#sound-voice').press('End')
  const withoutVoice=await page.evaluate(()=>window.starts.length)
  await page.click('#sound-test')
  await page.waitForFunction(count=>window.starts.length>=count+2,withoutVoice)
  const voiceDuration=await page.evaluate(()=>window.starts.at(-1))
  assert.ok(voiceDuration>1&&voiceDuration<2,lang+' recorded voice '+voiceDuration)
  // Two auditions in one task reproduce the lost click without depending
  // on the runner's render speed. Expect both UI and voice each time.
  const repeats=await page.locator('#sound-test').evaluate(button=>{
    const start=window.starts.length
    button.click()
    button.click()
    return window.starts.slice(start)
  })
  assert.equal(repeats.length,4)
  assert.deepEqual(repeats.slice(0,2),repeats.slice(2))
  assert.equal(repeats[3],voiceDuration)
  const paths=assets.map(([path,status])=>status===200&&path)
  for(const name of ['airburst','alarm','ambient','cannon','complete','convert','cry','disaster','elephant','epoch','flyby','hooves','music','oar','ram','research','siege','strike','submarine','torpedo','transport','ui','warship','work'])
    assert.ok(paths.includes('/audio/'+name+'.ogg'),JSON.stringify({missing:name,assets}))
  assert.ok(paths.includes('/audio/voice-'+lang+'-complete.ogg'),JSON.stringify(assets))
  assert.ok(paths.includes('/audio/voice-'+lang+'-alarm.ogg'),JSON.stringify(assets))
  await page.check('#sound-mute')
  await page.waitForFunction(()=>window.probe.state==='suspended')
  const count=await page.evaluate(()=>window.starts.length)
  await page.click('#sound-test')
  assert.equal(await page.evaluate(()=>window.starts.length),count)
  await page.click('#keys-save')
  await page.reload()
  await online()
  await open()
  assert.equal(await page.isChecked('#sound-mute'),true)
  assert.equal(await page.inputValue('#sound-music'),'0')
  assert.equal(await page.evaluate(()=>!!window.probe),false)
  await page.uncheck('#sound-mute')
  await page.waitForFunction(()=>window.probe?.state==='running')
  await page.click('#keys-cancel')
  await page.waitForFunction(()=>window.probe.state==='suspended')
  await open()
  assert.equal(await page.isChecked('#sound-mute'),true)
  await page.uncheck('#sound-mute')
  await page.click('#keys-save')
  await page.waitForFunction(()=>window.probe.state==='running')
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await page.waitForFunction(()=>window.probe.state==='suspended')
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await page.waitForFunction(()=>window.probe.state==='running')
  await page.setViewportSize({width:640,height:480})
  await open()
  assert.ok(await page.locator('#controls').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  // Drive the real mixer with consecutive player views, without relying on
  // room timing or other noises occupying the caption slot.
  await page.route('**/main.js',route=>route.fulfill({contentType:'text/javascript',body:`
    import {gameAudio} from '/audio.js'
    import {t} from '/language.js'
    localStorage.setItem('earth.audio.v1',JSON.stringify({captions:true,music:0,ambient:0,voice:100}))
    const mixer=gameAudio(t,()=>({x:0,z:0,distance:20,yaw:0}))
    window.flight=(tick,x,shot)=>mixer.sync({tick,entities:[],aircraft:[{owner:1,id:0,x,z:0,hp:425,shot}]},0)
    window.site=(tick,buildLeft,hp)=>mixer.sync({tick,entities:[{owner:0,id:1,x:1,z:0,buildLeft,hp}]},0)
    window.flight(8,3)
  `}))
  await page.reload()
  await page.waitForFunction(()=>!!window.flight)
  await page.keyboard.press('a')
  await page.waitForFunction(()=>window.starts.length===2&&window.probe.state==='running')
  const caption=page.locator('#sound-caption')
  await page.evaluate(()=>window.flight(9,4))
  assert.equal(await caption.textContent(),lang==='de'?'Jäger im Überflug':'Fighter flyby')
  await page.waitForFunction(()=>window.level()>.001)
  await page.waitForTimeout(2250)
  await page.evaluate(()=>window.flight(10,4,{x:2,z:0}))
  assert.equal(await caption.textContent(),lang==='de'?'Bordwaffenfeuer':'Aircraft gunfire')
  await page.waitForFunction(()=>window.level()>.001)
  const effects=await page.evaluate(()=>window.starts.slice(2))
  assert.equal(effects.length,2)
  assert.ok(Math.abs(effects[0]-1)<.02&&Math.abs(effects[1]-.34)<.02)
  // Three notices inside one cooldown. Construction takes priority over
  // incidental noise, then the attack warning interrupts the announcement.
  const notices=await page.evaluate(()=>{
    const text=()=>document.querySelector('#sound-caption').textContent
    window.site(11,1,100)
    window.site(12,0,100)
    const built=text(),before=window.starts.length
    window.site(13,0,90)
    const warned=text(),after=window.starts.length
    window.site(14,0,80)
    return {built,warned,starts:after-before,repeats:window.starts.length-after}
  })
  assert.deepEqual(notices,{
    built:lang==='de'?'Gebäude fertig.':'Building complete.',
    warned:lang==='de'?'Wir werden angegriffen!':'We are under attack!',
    starts:2,repeats:0
  })
  assert.deepEqual(errors,[])
  console.log({lang,chromium:browser.version(),rms,starts:count})
  await page.close()
}
try{for(const lang of ['de','en'])await run(lang)}finally{await browser.close()}
