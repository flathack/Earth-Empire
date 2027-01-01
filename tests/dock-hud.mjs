import {dockPreview} from './dock-placement.mjs'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/hud'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.GPU==='1'?
    ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
    ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

try{
  for(const [profile,lang] of [['EE','de'],['AoC','en']]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    const timeout=process.env.LITE?90000:33000
    page.setDefaultTimeout(timeout)
    const errors=[],orders=[]
    let game
    const dock=()=>game.entities.find(e=>e.type==='dock'&&e.owner===0)
    const stock=()=>['food','wood','iron'].map(key=>game.players[0][key])
    const snap=name=>page.screenshot({path:dir+'/'+profile+'-dock-'+name+'.jpg',quality:94})
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>{
      socket.on('framereceived',({payload})=>{
        const packet=JSON.parse(payload)
        if(packet.type==='state')game=packet.game
        if(packet.type==='error')errors.push(packet.message)
      })
      socket.on('framesent',({payload})=>{
        const {cmd}=JSON.parse(payload)
        if(cmd)orders.push(cmd)
      })
    })
    const de=lang==='de'
    const cancel=page.locator('#actions [data-command=cancel]')
    const train=page.locator('#actions [data-command=transport]')
    const upgrades=[
      ['transport','ferryRefit',[0,30,0],page.locator('#actions [data-unit=ferryRefit]')],
      ['warRaft','frigateRefit',[0,20,20],page.locator('#actions [data-unit=frigateRefit]')],
      ['boat','refit',[50,50,0],page.getByRole('button',{name:de?/^Fischerboot aufwerten/:/^Upgrade fishing boat/})]
    ]
    async function blocked(button,code,pattern){
      await button.and(page.locator('[data-blocked='+code+']:disabled')).waitFor()
      const reason=await button.locator('span').getAttribute('data-reason')
      assert.match(reason,pattern)
      assert.ok((await button.getAttribute('aria-description')).includes(reason))
      assert.ok((await button.getAttribute('title')).includes(reason))
      await button.evaluate(el=>el.click())
    }
    async function refund(button,kind,initial){
      await cancel.click()
      await button.and(page.locator(':enabled')).waitFor()
      assert.equal(orders.at(-1).type,'cancel')
      assert.equal(orders.at(-1).kind,kind)
      assert.equal(dock().queue.length,0)
      assert.deepEqual(stock(),initial)
      assert.equal(await button.locator('span').getAttribute('data-reason'),'')
      assert.deepEqual(errors,[])
    }
    try{
      await page.goto(origin+'/?frameProbe=1&room=dock-hud-'+profile+'-'+Date.now()+'&profile='+profile+
        '&lang='+lang+'&stock=river&startEpoch=4'+(process.env.LITE?'&lite=1&fps=2':''))
      await page.locator('#status').getByText(/online/).waitFor()
      assert.equal(game.settings.profile,profile)
      await page.mouse.move(490,290)
      await page.mouse.down()
      await page.mouse.move(670,405,{steps:6})
      await page.mouse.up()
      await dockPreview(page,page.getByRole('button',{name:de?/^Hafen · 175 Holz/:/^Dock · 175 Wood/}))
      await page.mouse.click(643,399)
      const end=Date.now()+timeout
      while(!dock()||dock().buildLeft){
        assert.deepEqual(errors,[])
        if(Date.now()>end)throw Error('Missing completed dock')
        await page.waitForTimeout(100)
      }
      const {x,z}=dock()
      assert.ok(Math.abs(x+13)<.8&&Math.abs(z-4.65)<.8,JSON.stringify({x,z}))
      console.log(profile,'dock',x,z)
      assert.deepEqual([x,z],[orders[0].x,orders[0].z])
      assert.ok(!Number.isInteger(x)&&!Number.isInteger(z))
      await page.mouse.click(643,373)
      await train.waitFor()
      const help=page.locator('#action-help')
      for(const [kind,,,button] of upgrades){
        const unit=page.locator('#actions [data-command='+kind+']')
        const top=await button.boundingBox(),bottom=await unit.boundingBox()
        assert.ok(top.y+top.height<=bottom.y&&top.x===bottom.x,kind)
        for(const icon of [button,unit]){
          assert.equal(await icon.locator('span').evaluate(s=>s.clientWidth),1)
          await icon.hover()
          await help.waitFor()
          assert.ok((await help.textContent()).startsWith(await icon.textContent()))
        }
      }
      await page.mouse.move(10,10)
      await train.focus()
      await page.keyboard.press('Shift+Tab')
      await help.waitFor()
      assert.ok((await help.textContent()).startsWith(await upgrades[0][3].textContent()))
      await snap('icons')
      const initial=stock()
      assert.equal(initial[1],375)
      for(const [kind,job,cost,button] of upgrades){
        await button.click()
        await blocked(button,'queued',de?/Bereits in Auftrag gegeben/:/Already queued/)
        assert.equal(orders.at(-1).kind,kind)
        assert.equal(dock().queue[0].kind,job)
        assert.deepEqual(stock(),initial.map((n,i)=>n-cost[i]))
        if(job==='ferryRefit')await snap('queued')
        await refund(button,job,initial)
      }
      // A transport costs 250 wood. Reserving one leaves 125 for the next.
      await train.click()
      await blocked(train,'resources',de?/Rohstoffe fehlen.*125 Holz/:/Insufficient resources.*125 Wood/)
      assert.equal(game.players[0].wood,125)
      assert.equal(dock().queue[0].kind,'transport')
      await snap('shortage')
      await refund(train,'transport',initial)
      assert.deepEqual(orders.map(o=>o.type),['build','upgrade','cancel','upgrade','cancel','upgrade','cancel','train','cancel'])
      console.log(profile,lang,'free dock placement, three refits, shortage and four refunds verified')
    }catch(error){
      await snap('error').catch(()=>{})
      console.error(errors,orders)
      throw error
    }finally{await page.close()}
  }
}finally{await browser.close()}
