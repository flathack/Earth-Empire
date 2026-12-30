import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
await mkdir('build/cry',{recursive:true})
async function run(profile,lang){
  const url=origin+'/?room=cry-'+profile+'-'+Date.now()+'&profile='+profile+'&stock=deathmatch&frameProbe=1'
  const pages=[],views=[],errors=[],seen=[]
  for(const seat of [0,1]){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    pages.push(page)
    await page.addInitScript(l=>localStorage.setItem('language',l),lang)
    if(seat)await page.addInitScript(installPilot)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',s=>s.on('framereceived',({payload})=>{
      const m=JSON.parse(payload)
      if(m.type==='error')errors.push(m.message)
      if(m.type==='state'){
        views[seat]=m.game
        const unit=m.game.entities.find(e=>e.id===27)
        if(unit?.shaken&&!seen[seat])seen[seat]=[m.game.tick,unit.shaken]
      }
    }))
    await page.goto(url)
  }
  const [page,enemy]=pages
  async function wait(fn,timeout=15000){
    const until=Date.now()+timeout
    while(!fn()){
      assert.deepEqual(errors,[])
      if(Date.now()>until)throw Error('Timeout '+fn)
      await page.waitForTimeout(80)
    }
  }
  const hero=()=>views[0]?.entities.find(e=>e.unit==='sargon')
  try{
    await wait(()=>views[0]&&views[1])
    await page.click('#train-strategist')
    await enemy.evaluate(()=>window.play([{type:'move',ids:[27],x:-6.4,z:11}]))
    await wait(()=>hero()&&views[0].entities.some(e=>e.id===27),50000)
    await page.mouse.click(1069,587)
    const button=page.locator('#cry')
    await button.waitFor({timeout:5000})
    assert.match(await button.innerText(),lang==='de'?/Schlachtruf/:/Battle Cry/)
    await button.click()
    await page.keyboard.press('Escape')
    await page.keyboard.press('c')
    await page.mouse.click(994,461)
    await wait(()=>seen[0]&&seen[1],4000)
    assert.equal(seen[0][0]+seen[0][1],seen[1][0]+seen[1][1])
    assert.ok(await button.isDisabled())
    assert.equal(views[1].entities.find(e=>e.unit==='sargon')?.cryWait,undefined)
    await page.screenshot({path:'build/cry/'+profile+'.jpg',quality:92})
    const frames=await page.evaluate(async()=>{
      let count=0
      const canvas=document.querySelector('#world'),inc=()=>count++
      canvas.addEventListener('earth-render',inc)
      const start=performance.now()
      await new Promise(resolve=>setTimeout(resolve,5000))
      canvas.removeEventListener('earth-render',inc)
      return count*1000/(performance.now()-start)
    })
    await wait(()=>!hero().cryWait)
    assert.ok(await button.isEnabled())
    assert.ok(!views[1].entities.find(e=>e.id===27).shaken)
    assert.deepEqual(errors,[])
    console.log(profile,seen,views[0].tick,browser.version(),frames.toFixed(1))
  }catch(e){
    await page.screenshot({path:'build/cry/'+profile+'-failure.jpg'})
    console.error(errors,hero(),views[0]?.entities.find(e=>e.id===27))
    throw e
  }finally{for(const p of pages)await p.close()}
}
try{
  await run('EE','de')
  await run('AoC','en')
}finally{await browser.close()}
