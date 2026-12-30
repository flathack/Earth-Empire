import {chromium} from 'playwright'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const seen=new Set(),pages=[],views=[],errors=[]
const url=origin+'/?room=flame-'+Date.now()+'&profile=AoC&stock=deathmatch&startEpoch=3&lobby=1&civilizations=preset'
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
        if(packet.game.entities.some(e=>e.shot?.flaming))seen.add(seat)
      }
    }))
    await page.goto(seat?await pages[0].inputValue('#invite'):url)
    await page.click('#civ-choices button')
    await page.selectOption('#civ-presets','1')
    assert.match(await page.innerText('#civ-note'),seat?/Flaming arrows/:/Brandpfeile/)
    if(seat)await page.selectOption('#civ-presets','2')
    await page.click('#civ-apply')
    await page.locator('#ready:enabled').waitFor()
  }
  for(const page of pages)await page.click('#ready')
  await pages[0].click('#start-match')
  for(const page of pages)await page.locator('#waiting').waitFor({state:'hidden'})
  await wait(()=>views[0]?.tick>0&&views[1]?.tick>0)
  const page=pages[0],pilot=(seat,cmd)=>pages[seat].evaluate(c=>window.play([c]),cmd)
  const find=id=>views[0].entities.find(e=>e.id===id)
  const range=()=>views[0].entities.find(e=>e.type==='archery')
  const bow=()=>views[0].entities.find(e=>e.unit==='bowman')
  await pilot(1,{type:'move',ids:[31,32],x:20,z:-20})
  await pilot(0,{type:'build',ids:[3,4],kind:'archery',x:-16,z:9})
  await wait(()=>range()&&!range().buildLeft)
  await pilot(0,{type:'train',ids:[range().id],kind:'bowman'})
  await wait(bow)
  await pilot(0,{type:'move',ids:[bow().id],x:1,z:-12})
  await wait(()=>find(26)&&bow()&&!bow().order&&bow().z<0)
  // Reconnect to restore the UI's sequence number after scripted setup.
  await page.reload()
  await page.click('#heritage-open')
  assert.match(await page.innerText('#heritage-flaming'),/Brandpfeile/)
  await page.click('#heritage-close')
  const map=page.locator('#map'),box=await map.boundingBox()
  async function centre({x,z}){
    await map.click({position:{x:box.width*(.5+x/100),y:box.height*(.5+z/100)}})
    await page.waitForTimeout(700)
  }
  await centre(bow())
  await page.mouse.move(600,365)
  await page.mouse.down()
  await page.mouse.move(660,425,{steps:5})
  await page.mouse.up()
  await page.locator('#flaming').waitFor({timeout:5000})
  await centre(find(26))
  await page.screenshot({path:'build/flaming357.jpg',quality:92})
  await page.click('#flaming')
  await page.mouse.click(640,395)
  await wait(()=>seen.size===2&&find(26)?.hp<find(26)?.maxHp)
  assert.equal(bow().order.flaming,1)
  await wait(()=>find(26)?.burning)
  await page.screenshot({path:'build/burning357.jpg',quality:92})
  assert.deepEqual(errors,[])
  console.log('Brandpfeile nach Neuladen, Geschoss für beide Spieler und Brand',views.map(v=>v.tick))
}finally{await browser.close()}
