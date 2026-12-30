import {dockPreview} from './dock-placement.mjs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/hud'
if(import.meta.url===pathToFileURL(process.argv[1]).href)
  await navalYardHud([['EE','de',10],['AoC','en',14]])

export async function navalYardHud(cases,exercise){
  await mkdir(dir,{recursive:true})
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:process.env.GPU==='1'?
      ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
      ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

  try{
    for(const [profile,lang,epoch] of cases){
      const page=await browser.newPage({viewport:{width:1280,height:800}})
      const timeout=process.env.LITE?90000:45000
      page.setDefaultTimeout(timeout)
      const errors=[],orders=[]
      let game
      const yard=()=>game?.entities.find(e=>e.type==='navalYard'&&e.owner===0)
      const snap=name=>page.screenshot({path:dir+'/'+profile+'-yard-'+name+'.jpg',quality:94})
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
      const de=lang==='de',stock=exercise?'deathmatch':'river'
      try{
        await page.goto(origin+'/?frameProbe=1&room=yard-hud-'+profile+'-'+Date.now()+'&profile='+profile+
          '&lang='+lang+'&stock='+stock+'&startEpoch='+epoch+(process.env.LITE?'&lite=1&fps=2':''))
        await page.locator('#status').getByText(/online/).waitFor()
        assert.equal(game.settings.profile,profile)
        assert.equal(game.submarines,2)
        await page.mouse.move(490,290)
        await page.mouse.down()
        await page.mouse.move(670,405,{steps:6})
        await page.mouse.up()
        const button=page.locator('button[data-command="navalYard"]')
        const name=de?'Marinewerft':'Naval yard'
        assert.match(await button.textContent(),new RegExp(name+' · 225'))
        assert.match(await button.getAttribute('aria-description'),de?/U-Boote bauen/:/Build and upgrade submarines/)
        const wood=game.players[0].wood
        await dockPreview(page,button)
        await snap('preview')
        await page.mouse.click(643,399)
        async function waitForYard(){
          const end=Date.now()+timeout
          while(!yard()||yard().buildLeft){
            assert.deepEqual(errors,[])
            if(Date.now()>end)throw Error('Missing completed naval yard')
            await page.waitForTimeout(100)
          }
        }
        await waitForYard()
        const {x,z,id,hp}=yard()
        assert.equal(orders[0].kind,'navalYard')
        assert.deepEqual([x,z],[orders[0].x,orders[0].z])
        assert.ok(!Number.isInteger(x)&&!Number.isInteger(z))
        assert.equal(game.players[0].wood,wood-225)
        assert.equal(hp,epoch===10?10000:15000)
        await page.mouse.click(643,373)
        await page.locator('#name').filter({hasText:name}).waitFor()
        await page.locator('#info').filter({hasText:de?/U-Boote bauen/:/Build and upgrade submarines/}).waitFor()
        const train=page.locator('button[data-unit="hunter"]')
        const upgrade=page.locator('button[data-unit="hunterRefit"]')
        await train.waitFor()
        assert.match(await train.textContent(),de?/Küsten-U-Boot/:/Coastal Submarine/)
        assert.equal(await upgrade.count(),Number(epoch>=12))
        await snap('built')
        const afterReload=await exercise?.({page,train,upgrade,yard,snap,orders,errors,timeout,state:()=>game})
        if(process.env.GPU==='1'){
          const perf=await page.locator('#world').evaluate(canvas=>new Promise(resolve=>{
            const stamps=[]
            function sample(){
              stamps.push(performance.now())
              if(stamps.length<61)return
              canvas.removeEventListener('earth-render',sample)
              const gl=canvas.getContext('webgl2')
              const ext=gl.getExtension('WEBGL_debug_renderer_info')
              resolve({fps:Math.round(60000/(stamps[60]-stamps[0])),renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)})
            }
            canvas.addEventListener('earth-render',sample)
          }))
          console.log(profile,browser.version(),perf)
        }
        game=undefined
        await page.reload()
        await page.locator('#status').getByText(/online/).waitFor()
        await waitForYard()
        assert.deepEqual([yard().id,yard().x,yard().z,yard().hp],[id,x,z,hp])
        await afterReload?.()
        assert.deepEqual(errors,[])
        console.log(profile,name,x,z,hp,'reconnected')
      }catch(error){
        console.error(errors,orders)
        await snap('error')
        throw error
      }finally{await page.close()}
    }
  }finally{await browser.close()}
}
