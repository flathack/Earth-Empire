import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const mounted=!!process.env.MOUNTED_BONUS
const bonus=!mounted&&!!process.env.ARCHER_BONUS
const solo=bonus||mounted
const dir=mounted?'build/archery-mounted':bonus?'build/archery-bonus':'build/archery'
await mkdir(dir,{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  let game
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')game=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const room='archers-'+Date.now()
  const footMask=(1<<12)|(1<<13)|(1<<15)|(1<<16)|(1<<17)|(1<<18)
  const choice={profile:'AoC',version:mounted?7:6,preset:0,mask:mounted?footMask<<7:footMask}
  if(solo)await page.addInitScript(({room,choice})=>sessionStorage.setItem('earth:solo:'+room,JSON.stringify([
    choice,{profile:'AoC',version:1,preset:0,mask:1}
  ])),{room,choice})
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?profile=AoC&stock=deathmatch&startEpoch=4&room='+room+(solo?'&solo=1':''))
  await page.locator('#status').getByText(solo?/Einzelspieler/:/Spieler 1 · 1\/2 online/).waitFor()
  await page.mouse.move(510,330)
  await page.mouse.down()
  await page.mouse.move(650,398,{steps:6})
  await page.mouse.up()
  await page.getByRole('button',{name:/^Bogenschießplatz/}).click({timeout:3000})
  await page.mouse.click(280,399)
  await page.locator("#stock").getByText(/14775/).waitFor({timeout:4000})
  await page.mouse.click(280,399)
  await page.locator('#name').getByText('Bogenschießplatz').waitFor({timeout:3000})
  await page.getByRole('button',{name:/^Bogenschütze ·/}).waitFor({timeout:20000})
  for(const [unit,hp] of [['chariot-archer',180],['elephant-archer',600]]){
    const button=page.locator('button[data-unit="'+unit+'"]')
    await button.waitFor({state:'attached',timeout:3000})
    assert.ok((await button.evaluate(el=>el.style.getPropertyValue('--art'))).includes('/portraits.webp'),unit)
    const title=await button.getAttribute('title')
    if(mounted){
      const chariot=unit==='chariot-archer'
      assert.match(await button.textContent(),chariot?/48 Holz.*36 Gold/:/96 Nahrung.*64 Gold/)
      assert.equal(title,chariot?'♥ 225 · Angriff 20 · Reichweite 4.8 m · 5.3 s · Bevölkerung 2':'♥ 750 · Angriff 30 · Reichweite 4.8 m · 5.6 s · Bevölkerung 2')
    }else{
      assert.match(title,/Reichweite 4 m/,unit)
      assert.match(title,new RegExp('♥ '+hp+' '),unit)
    }
  }
  const train=page.getByRole('button',{name:/^Bogenschütze ·/})
  if(mounted){
    assert.match(await train.textContent(),/40 Holz.*30 Gold/)
    assert.equal(await train.getAttribute('title'),'♥ 95 · Angriff 9 · Reichweite 4 m · 7.6 s · Bevölkerung 1')
    await page.screenshot({path:dir+'/offer.jpg',quality:92})
  }
  if(bonus){
    assert.match(await train.textContent(),/32 Holz.*24 Gold/)
    assert.match(await train.getAttribute('title'),/^♥ 119 · Angriff 11 · Reichweite 4\.8 m · 5\.3 s · Bevölkerung 1$/)
    await page.screenshot({path:dir+'/offer.jpg',quality:92})
  }
  await train.click()
  const queue=page.locator('#info').getByText(/Bogenschütze/)
  await queue.waitFor({timeout:3000})
  await queue.waitFor({state:'detached',timeout:12000})
  await page.locator("#stock").getByText(bonus?/14743/:/14735/).waitFor({timeout:4000})
  await page.locator("#stock").getByText(bonus?/9976/:/9970/).waitFor({timeout:4000})
  await page.screenshot({path:dir+'/range.png'})
  for(const id of ['elephant-archer','chariot-archer']){
    await page.locator('button[data-unit="'+id+'"]').click()
  }
  const troops=()=>game.entities.filter(e=>e.owner===0&&['elephant-archer','chariot-archer'].includes(e.unit))
  const deadline=Date.now()+26000
  while(troops().length<2&&Date.now()<deadline)await page.waitForTimeout(100)
  assert.deepEqual(troops().map(e=>[e.unit,e.hp]),[['elephant-archer',mounted?750:600],['chariot-archer',mounted?225:180]])
  const {food,wood,gold}=game.players[0]
  assert.deepEqual([food,wood,gold],mounted?[14904,14687,9870]:bonus?[14880,14683,9851]:[14880,14675,9845])
  await page.mouse.move(400,200)
  await page.waitForTimeout(400)
  await page.screenshot({path:dir+'/mounted.png'})
  if(bonus){
    const {x,z,id}=game.entities.find(e=>e.owner===0&&e.unit==='bowman')
    const map=page.locator('#map'),box=await map.boundingBox()
    await map.click({position:{x:box.width*(.5+x/100),y:box.height*(.5+z/100)}})
    await page.mouse.move(600,365)
    await page.waitForTimeout(600)
    await page.mouse.down()
    await page.mouse.move(678,440,{steps:5})
    await page.mouse.up()
    if(await page.locator('#members').isVisible()){
      const member=page.locator('#members button[data-id="'+id+'"]')
      const next=page.locator('#members button[aria-label="Weitere Einheiten"]:enabled')
      while(!await member.count()&&await next.count())await next.click()
      await member.click({timeout:3000})
    }
    await page.locator('#attribute').waitFor({timeout:3000})
    assert.equal(await page.textContent('#name'),'Bogenschütze')
    assert.match(await page.textContent('#info'),/^♥ 119 \/ 119 .*Angriff 11 · Reichweite 4\.8 m/)
    assert.match(await page.textContent('#attribute option[value="health"]'),/119 → 136/)
    assert.match(await page.textContent('#attribute option[value="attack"]'),/11 → 12/)
    assert.match(await page.textContent('#attribute option[value="range"]'),/4\.8 → 5\.52/)
    await page.screenshot({path:dir+'/combat.jpg',quality:92})
  }
  assert.deepEqual(errors,[])
  console.log('Archery range construction and production passed in Chromium')
}catch(err){
  await browser.contexts()[0]?.pages()[0]?.screenshot({path:dir+'/failure.png'})
  throw err
}finally{await browser.close()}
