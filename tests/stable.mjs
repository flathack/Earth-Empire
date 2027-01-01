import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const gallery=process.env.GALLERY==='1'
const dir=gallery?'build/stable-gallery':'build/stable'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const timeout=process.env.LITE?90000:33000
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

const recruits={
  'war-elephant':{hp:600,attack:23,food:120,gold:80,de:'Kriegselefant',en:'War Elephant'},
  horseman:{hp:240,attack:17,food:60,gold:60,de:'Reiter',en:'Horseman'},
  'persian-cavalry':{hp:225,attack:18,food:55,gold:55,de:'Persische Kavallerie',en:'Persian Cavalry'},
  carabineer:{hp:425,attack:55,food:70,gold:65,de:"Karabinier",en:"Carabineer"},
  dragoon:{hp:480,attack:65,food:70,gold:65,de:'Dragoner',en:'Dragoon'}
}

async function run(profile,lang,epoch,unit,buildingHp){
  const rider=recruits[unit]
  const prefix=profile+'-'+lang+'-'+(unit==='horseman'?'':unit+'-')
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(timeout)
  const errors=[]
  let game,generation=0,order
  const site=()=>game?.entities.find(e=>e.owner===0&&e.type==='stable')
  const horse=()=>game?.entities.find(e=>e.owner===0&&e.unit===unit)
  const de=lang==='de'
  const name=de?'Stall':'Stable'
  const snap=id=>page.screenshot({path:dir+'/'+prefix+id+'.jpg',quality:94})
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
    assert.equal(game.stable,3)
    assert.equal(game.settings.profile,profile)
    assert.equal(game.players[0].epoch,epoch)
    await page.mouse.move(510,330)
    await page.mouse.down()
    await page.mouse.move(650,398,{steps:6})
    await page.mouse.up()
    const build=page.getByRole('button',{name:name+' · 225 '+(de?'Holz':'Wood')+' · 9 s',exact:true})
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
    assert.equal(site().hp,buildingHp)
    const train=offer(unit)
    await train.waitFor()
    const price=rider.food+(de?' Nahrung':' Food')+' + '+rider.gold+' Gold'
    assert.equal(await train.textContent(),rider[lang]+' · '+price)
    const hint=await train.getAttribute('title')
    assert.ok(hint.startsWith('♥ '+rider.hp+' · '+(de?'Angriff ':'Attack ')+rider.attack+' · '),hint)
    assert.ok(hint.endsWith(de?'Bevölkerung 2':'Population 2'),hint)
    assert.match(await train.evaluate(b=>getComputedStyle(b,'::before').backgroundImage),/stable-art\.svg/)
    assert.equal(await page.locator('#relief').getAttribute('data-kind'),'stable')
    const offers={
      3:['horseman'],
      4:['horseman','spear-cavalry','war-elephant'],
      5:['spear-cavalry','cataphract','persian-cavalry'],
      7:['royal-cuirassier','carabineer'],
      9:['imperial-cuirassier','dragoon']
    }
    const ids=await page.locator('#actions [data-unit][data-command=soldier]').evaluateAll(list=>list.map(b=>b.dataset.unit))
    assert.deepEqual(ids.sort(),offers[epoch].sort())
    if(epoch===4){
      const warning=await offer('war-elephant').getAttribute('title')
      assert.match(warning,de?
        /Trampelschaden.*1,1 m um den Elefanten.*Verbündete.*Eigene Truppen und Gebäude sind sicher/:
        /Trample damage.*1\.1 m of the elephant.*allies.*Your troops and buildings are safe/)
      for(const other of ['horseman','spear-cavalry'])
        assert.doesNotMatch(await offer(other).getAttribute('title'),/Trampel|Trample/)
    }
    const tick=game.tick
    await snap('offer')
    await wait(()=>game.tick>tick,'current state')
    if(gallery){
      await page.locator('#actions [data-command=rally]').click()
      await page.mouse.click(383,459)
      await wait(()=>site()?.rally,'rally')
    }
    await train.click()
    await wait(()=>site()?.queue.some(job=>job.unit===unit),'training')
    await wait(()=>horse(),'recruit')
    const recruit=horse().id
    assert.deepEqual([horse().hp,game.players[0].food,game.players[0].gold],[rider.hp,15000-rider.food,10000-rider.gold])
    if(gallery)await wait(()=>Math.hypot(horse().x-site().rally.x,horse().z-site().rally.z)<1,'rally reached')
    generation++
    game=undefined
    await page.reload()
    await wait(()=>site()?.id===id&&horse()?.id===recruit,'restored stable and recruit')
    assert.deepEqual([site().x,site().z,site().hp,horse().hp],[x,z,buildingHp,rider.hp])
    assert.equal(site().queue.length,0)
    if(gallery)await page.setViewportSize({width:1920,height:1080})
    const focusX=gallery?(x+horse().x)/2:x,focusZ=gallery?(z+horse().z)/2:z
    const map=page.locator('#map'),box=await map.boundingBox()
    await map.click({position:{x:box.width*(.5+focusX/100),y:box.height*(.5+focusZ/100)}})
    await page.mouse.move(640,350)
    await page.mouse.wheel(0,gallery?-970:-750)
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
    console.log(profile,unit,gallery?'1920x1080':'1280x800',fps,'rAF/s over 3s')
    await snap('restored')
    if(gallery&&unit==='war-elephant'){
      await page.mouse.move(1110,345)
      await page.mouse.down()
      await page.mouse.move(1490,745,{steps:5})
      await page.mouse.up()
      await page.locator('#name').getByText(rider[lang],{exact:true}).waitFor()
      await page.mouse.move(840,740)
      await page.waitForTimeout(500)
      await snap('selected')
    }
    assert.deepEqual(errors,[])
    console.log(profile,lang,'stable at',x,z,unit,'and stock verified after training, reload passed')
  }catch(error){
    if(errors.length)console.error(errors)
    await snap('error').catch(()=>{})
    throw error
  }finally{await page.close()}
}

try{
  if(process.env.TRAMPLE){
    await run('EE','de',4,'war-elephant',1250)
    await run('AoC','en',4,'war-elephant',1250)
  }else{
    await standard()
  }
}finally{await browser.close()}

async function standard(){
  if(!gallery){
    await run('EE','de',3,'horseman',1250)
    await run('AoC','en',4,'horseman',1250)
    if(!process.env.LITE)await run('EE','de',4,'war-elephant',1250)
  }
  await run('EE','de',5,'persian-cavalry',1875)
  await run('EE','de',7,'carabineer',1875)
  await run('AoC','en',9,'dragoon',2500)
}
