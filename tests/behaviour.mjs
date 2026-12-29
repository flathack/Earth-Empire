import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']})
await mkdir('build/tactics',{recursive:true})
try{
  for(const [profile,lang] of [['EE','de'],['AoC','en']]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
    page.setDefaultTimeout(15000)
    const errors=[]
    let view
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='state')view=packet.game
      if(packet.type==='error')errors.push(packet.message)
    }))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+
      '/?room=tactics-'+profile+'-'+Date.now()+'&profile='+profile+(process.env.LITE?'&lite=1&fps=2':''))
    const ready=()=>page.locator('#status').getByText(/online/).waitFor()
    await ready()
    const soldier=()=>view.entities.find(e=>e.type==='soldier'&&e.owner===0)
    async function select(){
      const {x,z}=soldier()
      const map=page.locator('#map'),box=await map.boundingBox()
      await map.click({position:{x:box.width*(.5+x/100),y:box.height*(.5+z/100)}})
      await page.mouse.move(600,365)
      await page.waitForTimeout(600)
      await page.mouse.down()
      // Allow the minimap click to round to a CSS pixel. At 1280 × 800 the
      // first soldier projects to x≈648 and the next to x≈684.
      await page.mouse.move(660,425,{steps:5})
      await page.mouse.up()
      await page.locator('#attribute').waitFor()
    }
    await select()
    const behaviour=page.locator('#behaviour'),formation=page.locator('#formation')
    const snap=label=>page.screenshot({path:'build/tactics/'+lang+'-'+label+'.jpg',quality:94})
    const wait=async check=>{
      const end=Date.now()+10000
      while(!check()){
        assert.deepEqual(errors,[])
        if(Date.now()>end)throw Error('Missing confirmation for '+check)
        await page.waitForTimeout(100)
      }
    }
    assert.equal(await behaviour.inputValue(),'retaliate')
    await page.keyboard.press('b')
    assert.ok(await behaviour.evaluate(el=>document.activeElement===el))
    await page.keyboard.press('Escape')
    await behaviour.blur()
    for(const mode of ['stand','aggressive','retaliate','scout','guard']){
      await behaviour.selectOption(mode)
      await wait(()=>(soldier().behaviour??'retaliate')===mode)
    }
    for(const kind of ['short','long','loose','staggered','deep','shallow','circle','outward']){
      await formation.selectOption(kind)
      await wait(()=>soldier().formation===kind)
      assert.equal(soldier().behaviour,'guard')
    }
    const symbols=await page.locator('.tactical-picker').evaluateAll(elements=>elements.map(el=>getComputedStyle(el).getPropertyValue('--badge-x')))
    assert.equal(new Set(symbols).size,2)
    await page.mouse.move(600,280)
    await page.click('#game-time')
    await page.locator('#game-time').getByText(/^\d+(\.\d+)? FPS$/).waitFor()
    await snap('guard')
    const fps=await page.textContent('#game-time')
    await page.mouse.click(815,360,{button:'right'})
    await wait(()=>soldier().order?.type==='move'&&!soldier().order.automatic)
    await wait(()=>soldier().order?.automatic&&soldier().order.guard)
    await page.reload()
    await ready()
    await select()
    assert.equal(await formation.inputValue(),'outward')
    assert.equal(await behaviour.inputValue(),'guard')
    await page.setViewportSize({width:390,height:844})
    await page.waitForTimeout(350)
    await snap('compact')
    await behaviour.selectOption('stand')
    await wait(()=>soldier().behaviour==='stand')
    assert.ok(await page.locator('#actions').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.deepEqual(errors,[])
    console.log(profile,lang,'five behaviours, eight formations, new post and reconnect passed',fps)
    await page.close()
  }
}finally{await browser.close()}
