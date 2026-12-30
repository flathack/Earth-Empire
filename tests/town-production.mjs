import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
await mkdir('build/hud',{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.GPU==='1'?
    ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
    ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

try{
  for(const [profile,lang] of [['EE','de'],['AoC','en']]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    const de=lang==='de'
    const errors=[]
    let game
    const site=type=>game.entities.find(e=>e.type===type&&e.owner===0)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',s=>s.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='state')game=packet.game
      if(packet.type==='error')errors.push(packet.message)
    }))
    const count=type=>game.entities.filter(e=>e.owner===0&&e.type===type).length
    async function waitForState(check,description){
      const deadline=Date.now()+15000
      while(!check()){
        assert.deepEqual(errors,[])
        if(Date.now()>deadline)throw Error('Missing server update for '+description)
        await page.waitForTimeout(50)
      }
    }
    const cancel=page.locator('#actions [data-command=cancel]')
    const snap=name=>page.screenshot({path:'build/hud/'+profile+'-orders-'+name+'.jpg',quality:94})
    async function reserve(kind,n){
      await page.locator('#actions [data-command='+kind+']').evaluate((b,count)=>{
        for(let i=0;i<count;i++)b.click()
      },n)
    }
    try{
      await page.goto(origin+'/?room=orders-'+profile+'-'+Date.now()+'&profile='+profile+
        '&lang='+lang+'&stock=river&startEpoch=4'+(process.env.LITE?'&lite=1&fps=2':''))
      await page.locator('#status').getByText(/online/).waitFor()
      const citizens=count('villager')
      await reserve('villager',8)
      await page.locator('#train-warrior[data-blocked=queue]:disabled').waitFor()
      assert.equal(site('town').queue.length,8)
      assert.equal(game.players[0].food,800)
      for(const id of ['#train-strategist','#train-warrior','[data-command=villager]']){
        const button=page.locator('#actions '+id)
        assert.ok(await button.isDisabled())
        assert.match(await button.getAttribute('aria-description'),de?/Warteschlange voll/:/Queue full/)
      }
      await snap('full')
      // Completing a villager also unlocks the hero. Exercise that case
      // before cancellation and require the actual refund from the server.
      if(!de)await waitForState(()=>count('villager')>citizens,'first villager')
      await cancel.click()
      await page.locator('#train-warrior:enabled').waitFor()
      await waitForState(()=>game.players[0].food===850,'town refund')
      assert.equal(site('town').queue.length+count('villager')-citizens,7)

      await page.mouse.move(510,330)
      await page.mouse.down()
      await page.mouse.move(650,398,{steps:6})
      await page.mouse.up()
      await page.getByRole('button',{name:/^Temp(el|le) ·/}).click()
      await page.mouse.click(280,399)
      const end=Date.now()+30000
      while(site('temple')?.buildLeft!==0){
        assert.deepEqual(errors,[])
        if(Date.now()>end)throw Error('Missing completed temple')
        await page.waitForTimeout(100)
      }
      await page.mouse.click(280,399)
      const prophets=count('prophet')
      await reserve('prophet',2)
      const priest=page.locator('#actions [data-command=priest]')
      await page.locator('[data-command=priest][data-blocked=resources]:disabled').waitFor()
      assert.match(await priest.getAttribute('aria-description'),/25 Gold/)
      assert.equal(game.players[0].gold,100)
      assert.equal(site('temple').queue.length+count('prophet')-prophets,2)
      await snap('temple')
      await cancel.click()
      await page.locator('[data-command=priest]:enabled').waitFor()
      await waitForState(()=>game.players[0].gold===300,'temple refund')
      assert.equal(site('temple').queue.length+count('prophet')-prophets,1)
      assert.deepEqual(errors,[])
      console.log(profile,lang,'full town, hero availability, temple shortage and refunds verified')
    }catch(error){
      await snap('error').catch(()=>{})
      console.error(errors)
      throw error
    }finally{await page.close()}
  }
}finally{await browser.close()}
