import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/sound'
await mkdir(dir,{recursive:true})
const lite=process.env.LITE==='1'
const graphics=lite?['--enable-unsafe-swiftshader']:
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface']
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:[...graphics,'--disable-gpu-compositing',
    '--autoplay-policy=user-gesture-required']})
async function run(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(lite?30000:12000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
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
  const online=()=>page.waitForFunction(()=>document.querySelector('#name').textContent.length>0&&
    document.querySelector('#actions button'))
  const open=async()=>{
    await page.click('#controls-open')
    if(!await page.locator('#sound-options').evaluate(d=>d.open))await page.click('#sound-options summary')
  }
  await page.goto(origin+'/?room=sound-'+lang+'-'+Date.now()+'&lang='+lang+(lite?'&lite=1&fps=0.25':''))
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
  // No network speech engine may receive a line. Test with and without a
  // matching local voice even on machines that have no voice installed.
  await page.evaluate(lang=>{
    window.lines=[]
    window.local=false
    const synth=window.speechSynthesis
    synth.getVoices=()=>[{lang,localService:false},{lang,localService:window.local}]
    synth.speak=line=>{window.lines.push([line.text,line.voice.localService,line.volume]);line.onend()}
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  },lang)
  await page.locator('#sound-voice').press('End')
  await page.click('#sound-test')
  assert.deepEqual(await page.evaluate(()=>window.lines),[])
  await page.evaluate(()=>{window.local=true})
  await page.click('#sound-test')
  assert.deepEqual(await page.evaluate(()=>window.lines),[[lang==='de'?'Gebäude fertig.':'Building complete.',true,1]])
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
  assert.deepEqual(errors,[])
  console.log({lang,chromium:browser.version(),rms,starts:count})
  await page.close()
}
try{for(const lang of ['de','en'])await run(lang)}finally{await browser.close()}
