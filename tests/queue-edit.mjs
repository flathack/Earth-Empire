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
    const page=await browser.newPage({viewport:process.env.LITE?{width:900,height:600}:{width:1280,height:800}})
    page.setDefaultTimeout(process.env.LITE?90000:45000)
    const errors=[]
    let game,tickMs
    const site=type=>game.entities.find(e=>e.type===type&&e.owner===0)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',s=>s.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='welcome')tickMs=packet.tickMs??100
      if(packet.type==='state')game=packet.game
      if(packet.type==='error')errors.push(packet.message)
    }))
    const orders=[]
    page.on('websocket',s=>s.on('framesent',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='command')orders.push(packet.cmd)
    }))
    const snap=name=>page.screenshot({path:'build/hud/'+profile+'-queue-'+name+'.jpg',quality:94})
    const online=()=>page.locator('#status').getByText(/online/).waitFor()
    const villagers=()=>game.entities.filter(e=>e.owner===0&&e.type==='villager').length
    const queue=()=>site('town').queue.map(j=>j.kind)
    const train='#actions [data-command=villager]'
    async function checkTimes(){
      const jobs=site('town').queue
      const scale=tickMs/(game.settings.speed??1)/1000
      const view=await page.evaluate(()=>{
        const progress=document.querySelector('#progress')
        const panel=document.querySelector('#production-queue')
        return {total:panel.dataset.eta,overflow:panel.scrollWidth-panel.clientWidth,
          left:progress.max-progress.value,info:document.querySelector('#info').textContent,
          train:document.querySelector('#actions [data-command=villager]').title,
          titles:Array.from(document.querySelectorAll('#production-queue li button'),b=>b.getAttribute('aria-label'))}
      })
      const duration=(jobs.at(-1).total*scale).toLocaleString(lang)
      assert.ok(view.train.includes(duration+' s'),view.train)
      assert.ok(view.info.includes(Math.ceil(view.left*scale)+' s'),view.info)
      let total=view.left
      assert.equal(view.titles.length,jobs.length)
      for(const [i,title] of view.titles.entries()){
        if(i)total+=jobs[i].left
        const eta=(lang==='de'?'Fertig in ca. ':'Ready in about ')+Math.ceil(total*scale)+' s'
        assert.ok(title.endsWith(eta),title+' / '+eta)
      }
      assert.equal(view.total,(lang==='de'?'Gesamt ca. ':'Total about ')+Math.ceil(total*scale)+' s')
      assert.equal(view.overflow,0)
    }
    const waiting=n=>page.locator(train+'[data-waiting="'+n+'"]').waitFor()
    const stock=(food,wood)=>{
      assert.equal(game.players[0].food,food)
      assert.equal(game.players[0].wood,wood)
    }
    try{
      await page.goto(origin+'/?room=queue-'+profile+'-'+Date.now()+'&profile='+profile+
        '&lang='+lang+'&stock=deathmatch&startEpoch=4'+(process.env.LITE?'&lite=1&fps=2':''))
      await online()
      const initial=villagers()
      stock(15000,15000)
      await page.locator('[data-tech=metal]').click()
      await page.locator('#production-queue [data-job=metal]').waitFor()
      await page.locator(train).click({modifiers:['Shift']})
      await waiting(5)
      assert.deepEqual(queue(),['metal',...Array(5).fill('villager')])
      assert.deepEqual(orders.filter(c=>c.type.startsWith('train')).map(c=>c.type),['trainFive'])
      stock(14600,14900)
      await checkTimes()
      await page.locator(train).click({button:'right'})
      await waiting(4)
      assert.equal(orders.at(-1).type,'dequeue')
      assert.equal(orders.at(-1).index,5)
      stock(14650,14900)
      await page.locator('#production-queue li button').nth(2).press('Enter')
      await waiting(3)
      assert.equal(orders.at(-1).type,'dequeue')
      assert.equal(orders.at(-1).index,2)
      stock(14700,14900)
      await page.locator('#progress').click()
      await waiting(2)
      assert.deepEqual(queue(),Array(3).fill('villager'))
      stock(14850,15000)
      await checkTimes()
      await page.locator(train).click({modifiers:['Shift']})
      await waiting(7)
      assert.ok(await page.locator(train).isDisabled())
      await page.locator(train).click({button:'right',force:true})
      await waiting(6)
      assert.equal(orders.at(-1).index,7)
      stock(14650,15000)
      game=undefined
      await page.reload()
      await online()
      assert.ok(!game.players[0].tech.includes('metal'))
      assert.ok(queue().every(kind=>kind==='villager'))
      assert.equal(villagers()+queue().length,initial+7)
      stock(14650,15000)
      assert.deepEqual(errors,[])
      await snap('edited')
      console.log(profile,lang,'batch, right-click, keyboard, progress, refunds and reload verified')
    }catch(error){
      await snap('error').catch(()=>{})
      console.error(errors,orders)
      throw error
    }finally{await page.close()}
  }
}finally{await browser.close()}
