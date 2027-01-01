import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir='build/civilizations'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
async function run(profile,mode){
  const pages=[],packets=[],errors=[]
  const lang=profile==='EE'?'de':'en'
  const room='civ-'+profile+'-'+Date.now()
  const url=origin+'/?room='+room+'&profile='+profile+'&lobby=1&civilizations='+mode
  for(const seat of [0,1]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    pages.push(page)
    page.setDefaultTimeout(11000)
    await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type==='state')packets[seat]=packet
    }))
    if(seat)await page.goto(await pages[0].locator('#invite').inputValue())
    else await page.goto(url)
    await page.locator('#waiting[open]').waitFor()
    if(!seat)assert.equal(await page.locator('#lobby [name=civilizations]').inputValue(),mode)
    assert.equal(await page.locator('#ready').isDisabled(),true)
    await page.locator('#civ-choices button').click()
    assert.equal(await page.locator('#civ-preview').isVisible(),mode==='preset')
    if(mode==='preset'){
      await page.selectOption('#civ-age','15')
      await page.locator('#civ-figures[aria-label*="Space Age"]').waitFor()
    }
    const label=page.locator('#civ-summary')
    const pick=id=>page.locator('#civ-list button[value="'+id+'"]')
    if(mode==='custom'){
      assert.ok(await page.locator('#civ-apply').isDisabled())
      for(const id of [0,1,6,7,8,9,10])await pick(id).click()
      assert.match(await label.innerText(),/^100 \/ 100/)
      assert.ok(await pick(2).isDisabled())
      await page.evaluate(()=>localStorage.setItem('earth:civ:1:EE:1',JSON.stringify({profile:'EE',version:1,preset:0,mask:2047})))
      await page.locator('#civ-load').click()
      assert.match(await page.locator('#civ-note').textContent(),/Kein gültiger/)
      assert.match(await label.innerText(),/^100 \/ 100/)
      await page.locator('#civ-slots').selectOption('2')
      await page.locator('#civ-save').click()
      await pick(1).click()
      assert.match(await label.innerText(),/^81 \/ 100/)
      await page.locator('#civ-load').click()
      assert.equal(await pick(1).getAttribute('aria-pressed'),'true')
    }else{
      assert.equal(await page.locator('#civ-presets option').count(),profile==='EE'?21:24)
      await page.locator('#civ-presets').selectOption('3')
      assert.ok(await pick(0).isDisabled())
      assert.ok(await page.locator('#civ-storage').isHidden())
    }
    assert.match(await label.innerText(),/^100 \/ 100/)
    if(!seat){
      await page.screenshot({path:dir+'/'+mode+'.jpg',quality:86})
      await page.setViewportSize({width:390,height:844})
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth))
      await page.setViewportSize({width:1280,height:800})
    }
    await page.locator('#civ-apply').click()
    await page.locator('#ready:enabled').waitFor()
  }
  const [a,b]=pages
  try{
    await a.locator('#ready').click()
    await b.locator('#ready').click()
    await a.locator('#start-match:enabled').waitFor()
    for(const seat of [0,1]){
      const {choices,chosen}=packets[seat].lobby
      assert.equal(choices[1-seat],null)
      assert.deepEqual(chosen,[true,true])
    }
    await a.locator('#start-match').click()
    await a.locator('#waiting').waitFor({state:'hidden'})
    await a.mouse.click(640,398)
    const train=a.getByRole('button',{name:lang==='de'?/^Bürger · 40 Nahrung/:/^Citizen · 40 Food/})
    await train.waitFor()
    assert.equal(await train.getAttribute('title'),'5 s · V')
    const food=packets[0].game.players[0].food
    await train.click()
    await a.locator('#population').getByText(/7\/230$/).waitFor()
    assert.equal(packets[0].game.players[0].food,food-40)
    await a.reload()
    await a.locator('#population').getByText(/7\/230$/).waitFor()
    const {game}=packets[0]
    assert.equal(game.players[1],null)
    const overview=a.getByRole('button',{name:lang==='de'?'Zivilisation':'Civilization',exact:true})
    for(const width of [1280,390,640]){
      await a.setViewportSize({width,height:800})
      await overview.click()
      const dialog=a.locator('#heritage[open]')
      await dialog.waitFor()
      assert.match(await dialog.locator('h2').innerText(),new RegExp(profile+'$'))
      assert.ok(await dialog.locator('#heritage-summary').isVisible())
      assert.match(await dialog.locator('#heritage-summary').innerText(),/^100 \/ 100\b/)
      assert.equal(await dialog.locator('dt').count(),game.players[0].civilization.mask.toString(2).split('1').length-1)
      assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth))
      assert.ok(await dialog.getByText(lang==='de'?'Ausbildungskosten':'Training costs').isVisible())
      await a.screenshot({path:dir+'/bonuses-'+lang+'-'+width+'.jpg',quality:90})
      if(width===390)await a.keyboard.press('Escape')
      else await dialog.locator('button').click()
      await dialog.waitFor({state:'hidden'})
      assert.ok(await overview.evaluate(button=>{
        const r=button.getBoundingClientRect()
        return r.right<=document.querySelector('.network').getBoundingClientRect().left&&r.right<=innerWidth
      }))
    }
    await a.setViewportSize({width:1280,height:800})
    assert.equal(game.entities.filter(e=>e.type==='villager'&&e.owner===0&&e.maxHp===85).length,5)
    assert.deepEqual(errors,[])
    const fps=await a.evaluate(async()=>{
      const frame=()=>new Promise(requestAnimationFrame)
      const start=await frame()
      for(let i=1;i<60;i++)await frame()
      return (60000/(await frame()-start)).toFixed(1)
    })
    console.log(profile,mode,'100 points, 40 food, 5 s, 85 HP, 7/230 after reload',fps,'FPS')
  }catch(err){
    await a.screenshot({path:dir+'/error-'+mode+'.jpg',quality:80})
    console.log(errors)
    throw err
  }finally{
    for(const page of pages)await page.close()
  }
}
try{
  await run('EE','custom')
  await run('AoC','preset')
}finally{
  await browser.close()
}
