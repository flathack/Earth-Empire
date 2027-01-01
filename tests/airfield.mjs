import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const dir='build/hud'
await mkdir(dir,{recursive:true})
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:gpu?['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
    ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const [profile,lang,epoch,name,hp] of [['EE','de',10,'Flugplatz',11000],['AoC','en',15,'Airfield',16500]]){
    if(process.env.PROFILE&&process.env.PROFILE!==profile)continue
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    const timeout=process.env.LITE?90000:45000
    page.setDefaultTimeout(timeout)
    const errors=[],orders=[]
    let game
    const site=()=>game?.entities.find(e=>e.type==='airfield'&&e.owner===0)
    const snap=stage=>page.screenshot({path:dir+'/'+profile+'-airfield-'+stage+'.jpg',quality:94})
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>{
      socket.on('framereceived',({payload})=>{
        const packet=JSON.parse(payload)
        if(packet.type==='state')game=packet.game
        if(packet.type==='error')errors.push(packet.message)
      })
      socket.on('framesent',({payload})=>{
        const {cmd}=JSON.parse(payload)
        if(cmd?.type==='build')orders.push(cmd)
      })
    })
    async function wait(fn){
      const deadline=Date.now()+timeout
      while(!fn()){
        assert.deepEqual(errors,[])
        if(Date.now()>deadline)throw Error('Timeout '+fn)
        await page.waitForTimeout(100)
      }
    }
    try{
      await page.goto(origin+'/?frameProbe=1&room=airfield-'+profile+'-'+Date.now()+
        '&profile='+profile+'&lang='+lang+'&startEpoch='+epoch+(process.env.LITE?'&lite=1&fps=2':''))
      await page.locator('#status').getByText(/online/).waitFor()
      await wait(()=>game?.tick>0)
      assert.equal(game.settings.profile,profile)
      assert.equal(game.aviation,3)
      const wood=game.players[0].wood
      await page.mouse.move(742,410)
      await page.mouse.down()
      await page.mouse.move(1000,556,{steps:6})
      await page.mouse.up()
      const button=page.locator('button[data-command="airfield"]')
      await button.waitFor()
      assert.match(await button.textContent(),new RegExp(name+' · 425'))
      // Center the camera on a clear river-bank plot without sending a build order.
      const map=await page.locator('#map').boundingBox()
      await page.mouse.click(map.x+map.width*.295,map.y+map.height*.59)
      await page.mouse.move(960,475)
      await page.mouse.wheel(0,-775)
      await button.click()
      await page.mouse.move(964,539)
      if(profile==='AoC'){
        await page.mouse.down()
        await page.mouse.move(1210,409,{steps:10})
      }
      await page.locator('#world').evaluate(canvas=>new Promise(resolve=>
        canvas.addEventListener('earth-render',()=>resolve(true),{once:true})))
      await snap('preview')
      if(profile==='AoC')await page.mouse.up()
      else await page.mouse.click(964,539)
      await wait(()=>site()?.buildLeft>0)
      const {x,z,id}=site()
      assert.equal(orders.length,1)
      assert.equal(orders[0].kind,'airfield')
      if(profile==='AoC'){
        assert.equal(orders[0].runway.version,1)
        assert.ok(Math.abs(orders[0].runway.yaw)>.08)
        assert.ok(Math.abs(x+20.875)<.2&&Math.abs(z-8.718)<.2)
      }else assert.equal(orders[0].runway,undefined)
      assert.deepEqual(site().runway,orders[0].runway)
      assert.deepEqual([x,z],[orders[0].x,orders[0].z])
      assert.ok(!Number.isInteger(x)&&!Number.isInteger(z))
      assert.equal(game.players[0].wood,wood-425)
      await wait(()=>site()?.buildLeft===0)
      assert.equal(site().hp,hp)
      await page.mouse.click(964,525)
      await page.locator('#name').filter({hasText:name}).waitFor()
      await snap('built')
      if(gpu){
        const perf=await page.locator('#world').evaluate(canvas=>new Promise(resolve=>{
          const times=[]
          function frame(){
            times.push(performance.now())
            if(times.length<61)return
            canvas.removeEventListener('earth-render',frame)
            const gl=canvas.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info')
            resolve({fps:Math.round(60000/(times[60]-times[0])),renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)})
          }
          canvas.addEventListener('earth-render',frame)
        }))
        console.log(profile,browser.version(),perf)
      }
      const stock=()=>[game.players[0].gold,game.players[0].iron]
      async function cancelOrder(upgrade,method){
        const before=stock()
        await page.click(upgrade?'#fighter-upgrade':'#fighter-train')
        await wait(()=>game.flight.jobs[0]?.upgrade===upgrade)
        const train=page.locator('#fighter-train')
        await page.locator('#fighter-train[data-blocked=busy]:disabled').waitFor()
        const badge=await train.evaluate(el=>getComputedStyle(el,'::before').backgroundImage)
        assert.match(badge,/command-lock\.svg/)
        assert.match(badge,/ability-art\.svg/)
        assert.match(await train.locator('span').evaluate(el=>getComputedStyle(el,'::after').content),
          lang==='de'?/Flugplatz belegt/:/Airfield busy/)
        const button=page.locator('#cancelJob')
        assert.match(await button.textContent(),/ · K$/)
        assert.match(await button.getAttribute('title'),lang==='de'?/^Erstattung /:/^Refund /)
        assert.ok(stock().every((amount,i)=>amount<before[i]))
        if(method==='key')await page.keyboard.press('k')
        else if(method==='progress')await page.click('#progress',{button:'right'})
        else await button.click()
        await wait(()=>game.flight.jobs.length===0)
        await page.locator('#fighter-train:enabled:not([data-blocked])').waitFor()
        assert.doesNotMatch(await train.evaluate(el=>getComputedStyle(el,'::before').backgroundImage),/command-lock\.svg/)
        assert.deepEqual(stock(),before)
        assert.equal(game.flight.level,0)
        assert.equal(game.flight.planes.length,Number(upgrade))
      }
      await cancelOrder(false,'key')
      await cancelOrder(false,'button')
      await page.click('#fighter-train')
      const plane=()=>game?.flight?.planes[0]
      await wait(()=>plane()?.phase==='Hangar')
      await page.click('[data-command="dispatch"][data-plane="0"]')
      const dispatch=page.locator('[data-command="dispatch"][data-plane="0"]')
      assert.equal(await dispatch.getAttribute('aria-current'),'true')
      await page.mouse.click(1390,413)
      assert.equal(await dispatch.getAttribute('aria-current'),null)
      await wait(()=>plane()?.phase==='Patrol')
      await snap('patrol')
      await page.click('[data-command="recall"][data-plane="0"]')
      await wait(()=>plane()?.phase==='Hangar')
      if(epoch>10){
        await cancelOrder(true,'progress')
        await page.click('#fighter-upgrade')
        await wait(()=>game.flight.level===1)
      }
      game=undefined
      await page.reload()
      await page.locator('#status').getByText(/online/).waitFor()
      await wait(()=>site()?.buildLeft===0)
      assert.deepEqual(site().runway,orders[0].runway)
      assert.equal(plane()?.home,id)
      assert.equal(game.flight.level,epoch>10?1:0)
      assert.deepEqual([site().id,site().x,site().z,site().hp],[id,x,z,hp])
      assert.equal(game.players[0].wood,wood-425)
      assert.deepEqual(errors,[])
      console.log(profile,name,x,z,hp,'reconnected')
    }catch(error){
      console.error(errors,orders,site())
      await snap('error')
      throw error
    }finally{await page.close()}
  }
}finally{await browser.close()}
