import {chromium} from 'playwright'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const pages=[],views=[],errors=[]
const url=origin+'/?room=cover-'+Date.now()+'&profile=AoC&stock=deathmatch&startEpoch=7&lobby=1&civilizations=preset'
const wait=async check=>{
  const end=Date.now()+32000
  while(!check()){
    assert.deepEqual(errors,[])
    if(Date.now()>end)throw Error('Timeout '+check+' '+views.map(v=>v.tick))
    await pages[0].waitForTimeout(50)
  }
}
try{
  for(const seat of [0,1]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    pages.push(page)
    await page.addInitScript(installPilot)
    await page.addInitScript(lang=>localStorage.setItem('language',lang),seat?'en':'de')
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type==='state'){
        views[seat]=packet.game
        if(packet.game.entities.some(e=>e.owner!==seat&&e.cover!==undefined))errors.push('enemy timer')
      }
    }))
    await page.goto(seat?await pages[0].inputValue('#invite'):url)
    await page.click('#civ-choices button')
    await page.selectOption('#civ-presets','9')
    assert.match(await page.innerText('#civ-note'),seat?/Camouflage/:/Tarnung/)
    if(seat)await page.selectOption('#civ-presets','2')
    await page.click('#civ-apply')
    await page.locator('#ready:enabled').waitFor()
  }
  for(const page of pages)await page.click('#ready')
  await pages[0].click('#start-match')
  for(const page of pages)await page.locator('#waiting').waitFor({state:'hidden'})
  await wait(()=>views[0]?.tick>0&&views[1]?.tick>0)
  const unit=()=>views[0].entities.find(e=>e.owner===0&&e.type==='soldier')
  const scout=views[1].entities.find(e=>e.owner===1&&e.type==='villager')
  const move=(seat,id,x,z)=>pages[seat].evaluate(cmd=>window.play([cmd]),{ids:[id],type:'move',x,z})
  assert.equal(unit().unit,'arquebus')
  const id=unit().id,seen=()=>views[1].entities.some(e=>e.id===id)
  await move(1,scout.id,-5,8.5)
  await pages[0].click('#heritage-open')
  assert.match(await pages[0].innerText('#heritage-camouflage'),/Tarnung/)
  await pages[0].click('#heritage-close')
  await wait(()=>unit().cover===100&&!seen())
  const map=pages[0].locator('#map'),box=await map.boundingBox()
  await map.click({position:{x:box.width*(.5+unit().x/100),y:box.height*(.5+unit().z/100)}})
  const mouse=pages[0].mouse
  await mouse.move(600,365)
  await pages[0].waitForTimeout(600)
  await mouse.down()
  await mouse.move(660,425,{steps:5})
  await mouse.up()
  const info=pages[0].locator('#info')
  await info.filter({hasText:/Getarnt/}).waitFor({timeout:5000})
  await pages[0].screenshot({path:'build/cover354.jpg',quality:92})
  await move(0,id,-2.5,11.5)
  await wait(()=>seen()&&!unit().order)
  await info.filter({hasText:/Tarnung in/}).waitFor({timeout:5000})
  await wait(()=>unit().cover===100&&!seen())
  const {x,z}=unit()
  await move(1,scout.id,x,z-1.6)
  await wait(seen)
  await move(1,scout.id,-5,8.5)
  await wait(()=>!seen())
  assert.equal(unit().cover,100)
  await pages[0].evaluate(cmd=>window.play([cmd]),{ids:[id],type:'attack',target:scout.id})
  await wait(()=>seen()&&!unit().cover)
  await wait(()=>views[1].entities.some(e=>e.id===scout.id&&e.hp<scout.hp))
  assert.deepEqual(errors,[])
  console.log('AoC camouflage, movement, reacquisition and proximity passed at',views.map(v=>v.tick))
}finally{await browser.close()}
