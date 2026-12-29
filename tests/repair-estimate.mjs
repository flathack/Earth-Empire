import {chromium} from 'playwright'
import {mkdir,mkdtemp} from 'node:fs/promises'
import {once} from 'node:events'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {saveMatch} from '../src/saves.js'
import {createMatchServer} from '../src/server.js'

const dir='build/repair-estimate'
await mkdir(dir,{recursive:true})
const saveDir=await mkdtemp(dir+'/rooms-')
const container=process.env.EARTH_REPAIR_CONTAINER
let server,origin=process.env.EARTH_URL
if(!container){
  server=await createMatchServer({saveDir})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  origin='http://127.0.0.1:'+server.address().port
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const [profile,lang,enemy] of [['EE','de'],['AoC','en'],['EE','de',true]]){
    const room='Repair'+profile+Date.now(),file=saveDir+'/'+room+'.json'
    const game=createGame(2,{profile})
    game.entities[0].hp-=60
    game.entities[1].hp-=100
    if(enemy)game.entities[1].owner=1
    game.players[0].wood=lang==='de'?0:100
    saveMatch(file,{version:1,seats:[null,null],game})
    if(container)execFileSync('docker',['cp',file,container+':/data/'+room+'.json'])
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
    await page.goto(origin+'/?room='+room)
    const panel=page.locator('#repair-estimate')
    const snap=name=>page.screenshot({path:dir+'/'+profile+'-'+name+'.png'})
    try{
      await page.locator('#status').getByText(/online/).waitFor()
      await panel.waitFor()
      assert.match(await panel.innerText(),lang==='de'?/Mindestvorrat 1 Holz · Abzug 0/:/Minimum stock 1 Wood · Spent 0/)
      await page.mouse.click(830,460)
      await page.locator('#info').getByText(/1400 \/ 1500/).waitFor()
      if(enemy){
        await panel.waitFor({state:'hidden'})
        assert.equal(await panel.textContent(),'')
        assert.deepEqual(errors,[])
        console.log(profile,'foreign barracks hidden')
        continue
      }
      assert.match(await panel.innerText(),lang==='de'?/Fehlt 13 Holz/:/Minimum stock 13 Wood · Spent 13 Wood/)
      await page.click('#game-time')
      await page.locator('#game-time').getByText(/[0-9] FPS/).waitFor()
      await page.waitForTimeout(1200)
      console.log(profile,'1280x800',await page.locator('#game-time').textContent())
      await snap('stock')
      await page.setViewportSize({width:390,height:844})
      await page.waitForFunction(()=>innerWidth===390)
      const box=await panel.boundingBox()
      assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=390&&box.y+box.height<=844)
      await snap('mobile')
      await page.setViewportSize({width:1280,height:800})
      await page.waitForFunction(()=>innerWidth===1280)
      await page.mouse.move(490,290)
      await page.mouse.down()
      await page.mouse.move(670,405,{steps:6})
      await page.mouse.up()
      await panel.waitFor({state:'hidden'})
      await page.mouse.click(830,460,{button:'right'})
      const note=await page.locator('#notice').innerText()
      assert.match(note,lang==='de'?/Reparatur mit [2-4] Bürgern/:/Repair with [2-4] citizens/)
      assert.match(note,lang==='de'?/Fehlt 12 Holz/:/Spent 12 Wood/)
      await snap('crew')
      await page.mouse.click(830,460)
      if(lang==='en'){
        await page.locator('#info').getByText(/1500 \/ 1500/).waitFor()
        await panel.waitFor({state:'hidden'})
      }
      assert.deepEqual(errors,[])
      console.log(profile,note)
    }catch(error){
      await snap('error')
      console.error(await panel.textContent(),await page.locator('#notice').textContent())
      throw error
    }finally{await page.close()}
  }
}finally{
  await browser.close()
  await server?.shutdown()
}
