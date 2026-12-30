import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/stable'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const timeout=process.env.LITE?90000:33000
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

async function run(profile,lang,epoch){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(timeout)
  const errors=[]
  let game,generation=0,order
  const site=()=>game?.entities.find(e=>e.owner===0&&e.type==='stable')
  const horse=()=>game?.entities.find(e=>e.owner===0&&e.unit==='horseman')
  const de=lang==='de'
  const name=de?'Stall':'Stable'
  const snap=id=>page.screenshot({path:dir+'/'+profile+'-'+lang+'-'+id+'.jpg',quality:94})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('response',r=>{if(!r.ok()&&r.status()!==304&&/\.svg$/.test(r.url()))errors.push(r.url())})
  page.on('websocket',socket=>{
    const current=++generation
    socket.on('framereceived',({payload})=>{
      if(current!==generation)return
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type==='state')game=packet.game
    })
    socket.on('framesent',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.cmd?.type==='build'&&packet.cmd.kind==='stable')order=packet.cmd
    })
  })
  async function wait(condition,label){
    const limit=Date.now()+timeout
    while(!condition()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error(profile+' '+lang+' timeout '+label)
      await page.waitForTimeout(70)
    }
  }
  const offer=id=>page.locator('#actions [data-unit="'+id+'"][data-command=soldier]')
  try{
    await page.goto(origin+'/?room=stable-'+profile+'-'+Date.now()+'&profile='+profile+
      '&lang='+lang+'&stock=deathmatch&startEpoch='+epoch+(process.env.LITE?'&lite=1&fps=2':''))
    await page.locator('#status').getByText(/online/).waitFor()
    await wait(()=>game,'initial state')
    assert.equal(game.stable,1)
    assert.equal(game.settings.profile,profile)
    assert.equal(game.players[0].epoch,epoch)
    await page.mouse.move(510,330)
    await page.mouse.down()
    await page.mouse.move(650,398,{steps:6})
    await page.mouse.up()
    const build=page.getByRole('button',{name:name+' · 225 '+(de?'Holz':'Wood'),exact:true})
    await build.waitFor()
    assert.match(await build.evaluate(b=>getComputedStyle(b,'::before').backgroundImage),/build-art\.svg/)
    await build.click()
    await page.mouse.click(280,399)
    await wait(()=>order&&site(),'foundation')
    const {id,x,z}=site()
    assert.deepEqual([x,z],[order.x,order.z])
    assert.ok(!Number.isInteger(x)&&!Number.isInteger(z))
    assert.equal(game.players[0].wood,14775)
    await page.mouse.click(280,399)
    await page.locator('#name').getByText(name,{exact:true}).waitFor()
    await wait(()=>site()?.buildLeft===0,'completion')
    assert.equal(site().hp,1250)
    const train=offer('horseman')
    await train.waitFor()
    assert.match(await train.textContent(),de?/60 Nahrung .*60 Gold/:/60 Food .*60 Gold/)
    assert.match(await train.getAttribute('title'),de?/♥ 240 · Angriff 17 .*Bevölkerung 2/:/♥ 240 · Attack 17 .*Population 2/)
    assert.match(await train.evaluate(b=>getComputedStyle(b,'::before').backgroundImage),/stable-art\.svg/)
    assert.equal(await page.locator('#relief').getAttribute('data-kind'),'stable')
    for(const id of ['spear-cavalry','war-elephant'])assert.equal(await offer(id).count(),epoch===4?1:0)
    const tick=game.tick
    await snap('offer')
    await wait(()=>game.tick>tick,'current state')
    await train.click()
    await wait(()=>site()?.queue.some(job=>job.unit==='horseman'),'training')
    await wait(()=>horse(),'recruit')
    const recruit=horse().id
    assert.deepEqual([horse().hp,game.players[0].food,game.players[0].gold],[240,14940,9940])
    generation++
    game=undefined
    await page.reload()
    await wait(()=>site()?.id===id&&horse()?.id===recruit,'restored stable and recruit')
    assert.deepEqual([site().x,site().z,site().hp,horse().hp],[x,z,1250,240])
    assert.equal(site().queue.length,0)
    const map=page.locator('#map'),box=await map.boundingBox()
    await map.click({position:{x:box.width*(.5+x/100),y:box.height*(.5+z/100)}})
    await page.mouse.move(640,350)
    await page.mouse.wheel(0,-750)
    await page.waitForTimeout(process.env.LITE?1400:900)
    const fps=await page.evaluate(()=>new Promise(resolve=>{
      let frames=0,start
      function measure(time){
        start??=time
        if(time-start>=3000)return resolve(Math.round(frames*1000/(time-start)))
        frames++
        requestAnimationFrame(measure)
      }
      requestAnimationFrame(measure)
    }))
    console.log(profile,'1280x800',fps,'rAF/s over 3s')
    await snap('restored')
    assert.deepEqual(errors,[])
    console.log(profile,lang,'stable at',x,z,'horseman and stock verified after training, reload passed')
  }catch(error){
    await snap('error').catch(()=>{})
    throw error
  }finally{await page.close()}
}

try{
  await run('EE','de',3)
  await run('AoC','en',4)
}finally{await browser.close()}
