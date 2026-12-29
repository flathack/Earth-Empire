import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/university'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
async function run(profile,epoch,lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(45000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(lang=>{
    localStorage.setItem('language',lang)
    const stroke=CanvasRenderingContext2D.prototype.stroke
    CanvasRenderingContext2D.prototype.stroke=function(...args){
      if(this.canvas.id==='map'&&args[0] instanceof Path2D)window.sightPath=args[0]
      return stroke.apply(this,args)
    }
  },lang)
  // Sample the actual path passed to the minimap at the 10,000 cell centres.
  async function checkOutline(expected){
    await page.waitForFunction(expected=>{
      if(!window.sightPath)return false
      const ctx=document.querySelector('#map').getContext('2d')
      let cells=0
      for(let i=0;i<10000;i++){
        if(ctx.isPointInPath(window.sightPath,(i%100+.5)*1.72,(Math.floor(i/100)+.5)*1.72))cells++
      }
      return cells===expected
    },expected,{polling:200,timeout:5000})
  }
  const url=origin+'/?room=university-'+profile+'-'+Date.now()+'&profile='+profile+'&startEpoch='+epoch+'&stock=deathmatch'
  await page.goto(url+(process.env.LITE?'&lite=1':''))
  await page.locator('#status').getByText(/online/).waitFor()
  await page.mouse.move(510,330)
  await page.mouse.down()
  await page.mouse.move(650,398,{steps:6})
  await page.mouse.up()
  await page.getByRole('button',{name:/^Universit/}).click()
  await page.mouse.click(280,399)
  await page.locator('#stock').getByText(/14825$/).waitFor()
  await page.mouse.click(280,399)
  const sight=epoch===3
  const research=page.getByRole('button',{name:sight?/^Öllampe/:/^Pulley/})
  await research.waitFor()
  assert.match(await research.getAttribute('title'),sight?/Gebäudesicht \+1/:/Building HP \+50 % of base HP/)
  assert.match(await page.textContent('#info'),sight?/1000 \/ 1000 · Sichtweite 12/:/1000 \/ 1000 · Sight 13/)
  await checkOutline(sight?441:529)
  await page.screenshot({path:dir+'/'+profile+'-before.png'})
  await research.click()
  await research.waitFor({state:'detached'})
  await page.locator('#info').getByText(sight?/Sichtweite 13/:/1500 \/ 1500 · Sight 13/).waitFor()
  await checkOutline(529)
  console.log(profile,await page.evaluate(async()=>{
    const gl=document.querySelector('#world').getContext('webgl2')
    const renderer=gl.getExtension('WEBGL_debug_renderer_info')
    const frames=[]
    for(let i=0;i<=30;i++)frames.push(await new Promise(requestAnimationFrame))
    return {gpu:renderer&&gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL),fps:30000/(frames.at(-1)-frames[0])}
  }))
  await page.screenshot({path:dir+'/'+profile+'-after.png'})
  await page.keyboard.press('Space')
  await page.locator('#info').getByText(sight?/Sichtweite 18/:/6000 \/ 6000.*Sight 18/).waitFor()
  await checkOutline(1009)
  await page.reload()
  await page.locator('#info').getByText(sight?/Sichtweite 18/:/6000 \/ 6000.*Sight 18/).waitFor()
  await checkOutline(1009)
  assert.deepEqual(errors,[])
  await page.close()
}
try{
  await run('EE',3,'de')
  await run('AoC',4,'en')
  console.log('Both university research branches passed in Chromium')
}finally{await browser.close()}
