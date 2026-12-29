import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='build/hud'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
async function run(lang){
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(!r.ok()&&r.url().endsWith('.svg'))errors.push(r.url())})
  const el=id=>page.locator('#'+id)
  const group=el('groups').locator('button').first()
  const capture=name=>page.screenshot({path:dir+'/'+lang+'-'+name+'.jpg',quality:90})
  const layout=()=>page.evaluate(()=>{
    const rect=id=>document.getElementById(id).getBoundingClientRect()
    const stock=rect('stock'),map=rect('map'),selection=rect('selection')
    const fits=['selection','actions','stock','groups','map','navigation','commands','economy']
      .filter(id=>{
        const el=document.getElementById(id),r=rect(id)
        return r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||el.scrollWidth>el.clientWidth+1
      })
    const positioned=innerWidth===390?
      selection.bottom<=rect('commands').top&&selection.width===innerWidth&&rect('name').height<25:
      selection.right<=stock.left
    return {fits,anchored:stock.y>innerHeight*.72&&positioned&&stock.right<=map.left,
      x:map.x,y:map.y,stock:stock.y,square:Math.abs(map.width-map.height)<1}
  })
  try{
    await page.goto(origin+'/?room=hud-'+lang+'-'+Date.now()+'&lang='+lang+'&stock=deathmatch&startEpoch=4')
    await el('status').getByText(/online/).waitFor()
    await el('idle').getByText(/4$/).waitFor()
    await page.waitForTimeout(300)
    const town=await el('name').textContent()
    assert.equal(await el('groups').locator('button').count(),10)
    const initial=await layout()
    await capture('town')
    await el('idle').click()
    assert.equal(await el('name').textContent(),lang==='en'?'Citizen':'Bürger')
    assert.deepEqual(await layout(),initial)
    await el('idle').click({modifiers:['Shift']})
    await group.click({modifiers:['Shift']})
    assert.equal(await group.getAttribute('data-count'),'2')
    await el('idle').click()
    await page.keyboard.press('1')
    assert.equal(await el('name').textContent(),lang==='en'?'2 selected':'2 ausgewählt')
    await el('idle').click()
    await group.dblclick()
    assert.equal(await group.getAttribute('aria-pressed'),'true')
    await page.waitForFunction(()=>document.querySelector('#notice').hidden)
    for(const [width,height] of [[1280,720],[1920,1080],[2560,1440],[800,600],[640,480],[390,844]]){
      await page.setViewportSize({width,height})
      await page.waitForTimeout(250)
      const bounds=await layout()
      console.log(lang,width,bounds)
      await capture(width)
      assert.deepEqual(bounds.fits,[])
      assert.ok(bounds.anchored&&bounds.square)
    }
    await el('world').focus()
    await page.evaluate(()=>document.activeElement.blur())
    await page.keyboard.press('Space')
    assert.equal(await el('name').textContent(),town)
    assert.deepEqual(errors,[])
  }finally{await page.close()}
}
try{for(const lang of ['de','en'])await run(lang)}finally{await browser.close()}
