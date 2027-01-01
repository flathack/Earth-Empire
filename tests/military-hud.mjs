import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/hud'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

try{
  for(const [profile,lang] of [['EE','de'],['AoC','en']]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    page.setDefaultTimeout(process.env.LITE?90000:33000)
    const errors=[],orders=[]
    let game
    const site=()=>game.entities.find(e=>e.owner===0&&e.type==='stable')
    // The server keeps producing while Chromium renders the tooltip.
    // Count each paid elephant exactly once, including completed orders.
    const checkProduction=expected=>{
      const queue=site().queue
      assert.ok(queue.every(job=>job.unit==='war-elephant'))
      const trained=game.entities.filter(e=>e.owner===0&&e.type==='soldier'&&e.unit==='war-elephant')
      assert.equal(queue.length+trained.length,expected)
      return trained.length
    }
    page.on('pageerror',error=>errors.push(error.message))
    page.on('websocket',socket=>{
      socket.on('framereceived',({payload})=>{
        const packet=JSON.parse(payload)
        if(packet.type==='error')errors.push(packet.message)
        if(packet.type==='state')game=packet.game
      })
      socket.on('framesent',({payload})=>{
        const {cmd}=JSON.parse(payload)
        if(cmd)orders.push(cmd)
      })
    })
    const de=lang==='de'
    const title=de?'Stall':'Stable'
    const train='#actions [data-command=soldier][data-unit=war-elephant]'
    const elephant=page.locator(train)
    const snap=name=>page.screenshot({path:dir+'/'+profile+'-military-'+name+'.jpg',quality:94})
    try{
      await page.goto(origin+'/?room=military-'+profile+'-'+Date.now()+'&profile='+profile+
        '&lang='+lang+'&stock=river&startEpoch=4'+(process.env.LITE?'&lite=1&fps=2':''))
      await page.locator('#status').getByText(/online/).waitFor()
      assert.equal(game.settings.profile,profile)
      assert.equal(game.players[0].gold,500)
      await page.mouse.move(510,330)
      await page.mouse.down()
      await page.mouse.move(650,398,{steps:6})
      await page.mouse.up()
      await page.getByRole('button',{name:title+' · 225 '+(de?'Holz':'Wood')+' · 9 s',exact:true}).click()
      await page.mouse.click(280,399)
      const end=Date.now()+15000
      while(!site()){
        assert.deepEqual(errors,[])
        if(Date.now()>end)throw Error('Missing stable foundation')
        await page.waitForTimeout(70)
      }
      await page.mouse.click(280,399)
      await page.locator('#name').getByText(title,{exact:true}).waitFor()
      await elephant.waitFor()
      assert.ok(await elephant.isEnabled())
      // Six orders at 80 gold each leave 20. Submit the last five in one
      // browser task so a low rendering rate cannot complete the first one.
      await elephant.click()
      await page.locator('#production-queue [data-job=soldier]').first().waitFor()
      await elephant.evaluate(button=>{for(let i=0;i<5;i++)button.click()})
      await page.locator(train+'[data-blocked=resources]:disabled').waitFor()
      assert.equal(game.players[0].gold,20)
      checkProduction(6)
      const reason=await elephant.locator('span').getAttribute('data-reason')
      assert.match(reason,de?/Rohstoffe fehlen.*60 Gold/:/Insufficient resources.*60 Gold/)
      assert.ok((await elephant.getAttribute('aria-description')).includes(reason))
      assert.ok((await elephant.getAttribute('title')).includes(reason))
      await elephant.evaluate(button=>button.click())
      await elephant.hover()
      await snap('shortage')
      // Exercise both the queued and completed states on fast runners too.
      if(profile==='AoC'){
        const deadline=Date.now()+20000
        while(!checkProduction(6)){
          if(Date.now()>deadline)throw Error('Missing trained elephant')
          await page.waitForTimeout(100)
        }
      }
      await page.locator('#actions [data-command=cancel]').click()
      await page.locator(train+':enabled').waitFor()
      assert.equal(game.players[0].gold,100)
      const completed=checkProduction(5)
      assert.equal(await elephant.locator('span').getAttribute('data-reason'),'')
      assert.doesNotMatch(await elephant.getAttribute('aria-description'),/60 Gold/)
      assert.equal(orders.filter(cmd=>cmd.type==='train').length,6)
      assert.equal(orders.filter(cmd=>cmd.type==='cancel').length,1)
      assert.deepEqual(errors,[])
      console.log(profile,lang,'six paid orders, shortage and cancellation refund verified', {completed})
    }catch(error){
      await snap('error').catch(()=>{})
      console.error(errors,orders)
      throw error
    }finally{await page.close()}
  }
}finally{await browser.close()}
