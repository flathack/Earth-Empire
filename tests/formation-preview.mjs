import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {formations} from '../web/formations.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    const errors=[]
    let state,recording=false,confirmed
    const workers=()=>state.entities.filter(e=>e.owner===0&&e.type==='villager')
    page.on('pageerror',e=>errors.push(e.message))
    // Observe the actual preview passed to the renderer before releasing
    // the mouse. Neither the order packet nor the returned slots change.
    await page.route('**/march.js',async route=>{
      const response=await route.fetch()
      const module=await response.text()
      const body=module.replace('export function marchSlots(', 'function computePreview(')+
        '\nexport function marchSlots(...args){const result=computePreview(...args);window.previewSlots=structuredClone(result);return result}'
      await route.fulfill({response,body})
    })
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='state'){
        state=packet.game
        // Capture the first complete server order even if mouse.up is still
        // waiting for a slow renderer and several snapshots arrive together.
        if(recording&&!confirmed){
          const group=workers()
          if(group.length===4&&group.every(w=>w.order?.facing!==undefined))
            confirmed=group.map(({order:{x,z,facing}})=>({x,z,facing}))
        }
      }
      if(packet.type==='error')errors.push(packet.message)
    }))
    await page.goto(origin+'/?profile='+profile+'&room=shape-'+profile+'-'+Date.now()+(process.env.LITE?'&lite=1&fps=2':''))
    await page.locator('#info').getByText(/Moral 0/).waitFor()
    assert.equal(state.settings.profile,profile)
    await page.mouse.move(490,290)
    await page.mouse.down()
    await page.mouse.move(670,405,{steps:6})
    await page.mouse.up()
    assert.equal(workers().length,4)
    async function until(fn){
      const end=Date.now()+10000
      while(!fn()){
        assert.deepEqual(errors,[])
        assert.ok(Date.now()<end,JSON.stringify(workers()))
        await page.waitForTimeout(60)
      }
    }
    for(const [index,kind] of formations.entries()){
      await page.locator('#formation').selectOption(kind)
      await until(()=>workers().every(w=>w.formation===kind))
      await page.evaluate(()=>delete window.previewSlots)
      // Circle and outward share coordinates. A second order at the same
      // spot may finish before the next snapshot, so alternate destinations.
      const y=index%2?470:285
      await page.mouse.move(940,y)
      await page.mouse.down({button:'right'})
      await page.mouse.move(985,y-125,{steps:4})
      const preview=await page.evaluate(()=>window.previewSlots)
      assert.equal(preview.length,4)
      confirmed=undefined
      recording=true
      await page.mouse.up({button:'right'})
      await until(()=>confirmed)
      recording=false
      assert.deepEqual(confirmed,preview,profile+' '+kind)
      await page.click('#stop')
      await until(()=>workers().every(w=>!w.order))
    }
    assert.deepEqual(errors,[])
    console.log(profile,'eight four-person drag previews match authoritative destinations and headings')
    await page.close()
  }
}finally{await browser.close()}
