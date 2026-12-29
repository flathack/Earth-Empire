import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='build/hud'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const lang of ['de','en']){
    const page=await browser.newPage({viewport:{width:1280,height:720}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(15000)
    const metal=page.locator('[data-tech=metal]'),chisel=page.locator('[data-tech=chisel]')
    const queue=page.locator('#production-queue')
    const snap=name=>page.screenshot({path:dir+'/'+lang+'-research-'+name+'.jpg',quality:92})
    try{
      await page.goto(origin+'/?room=research-'+Date.now()+'&lang='+lang+'&startEpoch=4&stock=deathmatch')
      await metal.waitFor()
      const coverage=await page.evaluate(async()=>{
        const img=new Image()
        img.src='/research-art.svg'
        await img.decode()
        const canvas=document.createElement('canvas')
        canvas.width=img.width;canvas.height=img.height
        const ctx=canvas.getContext('2d',{willReadFrequently:true})
        ctx.drawImage(img,0,0)
        return Array.from({length:90},(_,i)=>ctx.getImageData(i%10*64,Math.floor(i/10)*64,64,64).data.filter((v,j)=>j%4===3&&v>128).length)
      })
      assert.ok(Math.min(...coverage)>300,JSON.stringify(coverage))
      const style=el=>el.evaluate(btn=>getComputedStyle(btn,'::before').backgroundPosition)
      assert.notEqual(await style(metal),await style(chisel))
      await metal.click()
      await queue.locator('[data-job=metal]').waitFor()
      assert.ok(await metal.isDisabled())
      assert.match(await metal.getAttribute('title'),lang==='de'?/Bereits in Auftrag/:/Already queued/)
      await chisel.click()
      await page.click('[data-command=villager]')
      await queue.locator('[data-job=villager]').waitFor()
      assert.deepEqual(await queue.locator('li').evaluateAll(nodes=>nodes.map(el=>el.dataset.job)),['metal','chisel','villager'])
      await metal.hover()
      await snap('queue')
      assert.ok(await page.locator('#actions').evaluate(el=>el.scrollHeight<=el.clientHeight+1))
      assert.ok(await page.locator('#production-queue').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      await page.click('[data-command=cancel]')
      await queue.locator('[data-job=metal]').waitFor({state:'detached'})
      assert.ok(await metal.isEnabled())
      await page.setViewportSize({width:390,height:844})
      await snap('compact')
      await queue.locator('[data-job=chisel]').waitFor({state:'detached'})
      assert.equal(await chisel.count(),0)
      await queue.waitFor({state:'hidden'})
      assert.deepEqual(errors,[])
      console.log(lang,'research, queue order, cancellation and completion passed')
    }catch(error){await snap('failure');console.error(errors);throw error}
    finally{await page.close()}
  }
}finally{await browser.close()}
