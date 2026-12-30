import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
await mkdir('build/care',{recursive:true})
async function run(profile,lang){
  const url=origin+'/?room=care-'+profile+'-'+Date.now()+'&profile='+profile+'&stock=deathmatch&frameProbe=1'
  const pages=[],views=[],errors=[]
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
    const patient=()=>views[0]?.entities.find(e=>e.id===3)
    await enemy.evaluate(()=>window.play([{type:'move',ids:[31],x:-12,z:7}]))
    await wait(()=>hero()&&views[1].entities.some(e=>e.id===3),50000)
    await page.mouse.click(1069,587)
    const button=page.locator('#heal')
    await button.waitFor({timeout:5000})
    assert.match(await button.innerText(),lang==='de'?/Heilen/:/Heal/)
    await button.click()
    await page.keyboard.press('Escape')
    await enemy.evaluate(()=>window.play([{type:'attack',ids:[31],target:3}]))
    await wait(()=>patient().hp<45)
    await enemy.evaluate(()=>window.play([{type:'move',ids:[31],x:-12,z:5}]))
    const before=patient().hp
    if(lang==='de')await button.click()
    await page.mouse.click(823,484,{button:lang==='de'?'left':'right'})
    await wait(()=>hero().order?.type==='heal',2500)
    assert.equal(hero().order.target,3)
    await page.screenshot({path:'build/care/'+profile+'.jpg',quality:92})
    await wait(()=>patient().hp===patient().maxHp&&!hero().order)
    assert.deepEqual(errors,[])
    console.log(profile,before,patient().hp,views[0].tick,browser.version())
  }catch(e){
    await page.screenshot({path:'build/care/'+profile+'-failure.jpg'})
    console.error(errors,hero(),views[0]?.entities.find(e=>e.id===3))
    throw e
  }finally{for(const p of pages)await p.close()}
}
try{
  await run('EE','de')
  await run('AoC','en')
}finally{await browser.close()}
