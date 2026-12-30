import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir='build/sight-'+(process.env.SIGHT_RUN||'current')
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
try{
  await page.goto(origin+'/?room=sight-'+Date.now()+'&lang=de&frameProbe=1')
  await page.locator('#idle').getByText(/4$/).waitFor()
  await page.mouse.move(960,540)
  await page.waitForTimeout(1800)
  const button=page.locator('#sight-mode')
  const shots={}
  for(const mode of ['auto','clear','solid','auto']){
    assert.equal(await button.getAttribute('data-mode'),mode)
    await page.waitForTimeout(500)
    if(mode==='auto'){
      const fps=await page.evaluate(async()=>{
        const canvas=document.querySelector('#world')
        let frames=0
        const count=()=>frames++
        canvas.addEventListener('earth-render',count)
        const start=performance.now()
        await new Promise(resolve=>setTimeout(resolve,5000))
        canvas.removeEventListener('earth-render',count)
        return frames*1000/(performance.now()-start)
      })
      console.log(browser.version(),mode,fps.toFixed(1))
      assert.ok(fps>0)
    }
    const image=await page.screenshot({path:dir+'/'+mode+'.jpg',quality:94})
    shots[mode]=image.toString('base64')
    await button.click()
  }
  // Compare identical regions across modes, independent of exact texture colours.
  const metrics=await page.evaluate(async shots=>{
    const canvas=document.createElement('canvas')
    canvas.width=1920
    canvas.height=1080
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const frames={}
    for(const [mode,encoded] of Object.entries(shots)){
      const image=new Image()
      image.src='data:image/jpeg;base64,'+encoded
      await image.decode()
      ctx.drawImage(image,0,0)
      frames[mode]=[ctx.getImageData(856,550,180,134).data,ctx.getImageData(812,455,170,72).data]
    }
    function difference(mode,region){
      const base=frames.solid[region],other=frames[mode][region]
      return base.reduce((sum,n,i)=>sum+Math.abs(n-other[i]),0)/base.length
    }
    return {roof:difference('auto',0),clearRoof:difference('clear',0),people:difference('auto',1)}
  },shots)
  console.log(metrics)
  assert.ok(metrics.clearRoof>10,'manual transparency should reveal the ground')
  assert.ok(metrics.roof<metrics.clearRoof*.1,'automatic mode should preserve the roof centre')
  assert.ok(metrics.people>3,'citizens should be visible through the roof edge')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
