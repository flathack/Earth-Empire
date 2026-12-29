import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
await mkdir('build/attributes',{recursive:true})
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
      '/?room=attributes-'+profile+'-'+Date.now()+'&profile='+profile+(process.env.LITE?'&lite=1&fps=2':''))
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
    const food=view.players[0].food
    await page.selectOption('#attribute','health')
    assert.match(await page.locator('#attribute option:checked').textContent(),/85 → 98/)
    await page.screenshot({path:'build/attributes/'+profile+'-selection.png'})
    await page.click('#improve')
    await page.locator('#info').getByText(lang==='de'?/Lebenspunkte [0-5] s/:/Hit points [0-5] s/).waitFor()
    assert.equal(view.players[0].food,food-60)
    await page.reload()
    await ready()
    await select()
    await page.locator('#info').getByText(/98 \/ 98.*2\/10/).waitFor()
    await page.screenshot({path:'build/attributes/'+profile+'-result.png'})
    assert.equal(soldier().maxHp,98)
    assert.equal(view.players[0].food,food-60)
    assert.equal(view.players[0].improvements.spearman.levels,4)
    assert.deepEqual(errors,[])
    console.log(profile,lang,'health, cost and reconnect verified',view.tick)
    await page.close()
  }
}finally{await browser.close()}
