import {inspectSelection} from './helpers/hud-layout.js'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/temple'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
async function run(profile,epoch,lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(33000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(lang=>{
    localStorage.setItem('language',lang)
  },lang)
  let state
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')state=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  const url=origin+'/?room=temple-'+profile+'-'+Date.now()+'&profile='+profile+'&startEpoch='+epoch+'&stock=deathmatch'
  await page.goto(url+(process.env.LITE?'&lite=1':''))
  await page.locator('#status').getByText(/online/).waitFor()
  await page.mouse.move(510,330)
  await page.mouse.down()
  await page.mouse.move(650,398,{steps:6})
  await page.mouse.up()
  async function wait(condition){
    const limit=Date.now()+28000
    while(!condition()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error('Timeout '+condition)
      await page.waitForTimeout(70)
    }
  }
  const temple=()=>state.entities.find(e=>e.type==='temple')
  const unit=type=>state.entities.find(e=>e.type===type)
  const snap=name=>page.screenshot({path:dir+'/'+lang+'-'+name+'.jpg',quality:86})
  try{
    await page.getByRole('button',{name:/^Temp(el|le)/}).click()
    await page.mouse.click(280,399)
    await wait(()=>temple()?.buildLeft===0)
    assert.equal(state.players[0].wood,14775)
    assert.equal(state.players[0].stone,4950)
    await page.mouse.click(280,399)
    const range=page.locator('#info').getByText(lang==='de'?/Schutzradius 8 m/:/Protection radius 8 m/)
    await range.waitFor()
    const research=page.getByRole('button',{name:lang==='de'?/^Standhaftigkeit 1/:/^Fortitude 1/})
    await snap('temple')
    await inspectSelection(page,lang,'temple')
    await page.getByRole('button',{name:/^Prophet ·/}).click()
    await research.click()
    await page.getByRole('button',{name:/^Priest(er)? ·/}).click()
    await wait(()=>unit('prophet'))
    assert.equal(unit('prophet').maxHp,150)
    await wait(()=>unit('prophet').maxHp===165)
    await wait(()=>unit('priest'))
    const p=state.players[0]
    assert.deepEqual([p.food,p.gold,p.wood],[14750,9625,14775])
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    const {x,z}=unit('prophet')
    await page.locator('#map').click({position:{x:Math.round(86+1.72*x),y:Math.round(86+1.72*z)}})
    await page.waitForTimeout(350)
    await page.mouse.move(620,354)
    await page.mouse.down()
    await page.mouse.move(652,399,{steps:5})
    await page.mouse.up()
    await snap('select')
    if(process.argv.includes('--status')){
      const kind=profile==='EE'?'malaria':'plague'
      await page.mouse.click(815,365,{button:'right'})
      await wait(()=>unit('prophet').x!==x)
      await wait(()=>!unit('prophet').order)
      const button=page.locator('[data-command='+kind+']')
      await button.click({timeout:4000})
      await page.mouse.click(555,300)
      await page.locator('#notice').getByText(/Land|land/).waitFor()
      assert.equal(unit('prophet').power,100)
      await page.mouse.move(1057,409)
      await page.waitForTimeout(300)
      await snap('status-target')
      await page.mouse.click(1057,409)
      const affected=()=>state.entities.filter(e=>e.affliction?.kind===kind)
      await wait(()=>affected().length)
      const first=affected()[0]
      await page.mouse.click(1057,409)
      await page.locator('#info').getByText(/Malaria|Plague|Pest/).waitFor()
      await page.click('#game-time')
      await page.locator('#game-time').getByText(/^\d+(\.\d+)? FPS$/).waitFor()
      await wait(()=>affected().some(e=>e.id===first.id&&e.hp<first.hp))
      await wait(()=>affected().length>=2)
      await snap('status')
      console.log(profile,kind,affected().length,'affected',await page.textContent('#game-time'))
      await wait(()=>!affected().length)
      assert.equal(state.entities.some(e=>e.id===first.id),kind==='malaria')
      assert.deepEqual(errors,[])
      console.log(profile,lang,kind,'status expired')
      await page.close()
      return
    }
    if(process.argv.includes('--volcano')){
      const button=page.getByRole('button',{name:lang==='de'?/^Vulkan ·/:/^Volcano ·/})
      await button.click({timeout:4000})
      assert.match(await button.getAttribute('title'),/Einschlag 2 m|Impact 2 m/)
      const [x,z]=profile==='EE'?[805,406]:[560,300]
      await page.mouse.move(x,z)
      await page.waitForTimeout(300)
      await snap('volcano-target')
      await page.mouse.click(x,z)
      const field=()=>state.disasters?.find(f=>f.kind==='volcano')
      await wait(()=>field())
      assert.equal(field().left,8)
      assert.equal(Math.abs(field().z)<4,profile==='AoC')
      assert.ok(await button.isDisabled())
      await page.click('#game-time')
      await page.locator('#game-time').getByText(/^\d+(\.\d+)? FPS$/).waitFor()
      await wait(()=>field()?.left===7&&field().next-state.tick<=6)
      await snap('volcano')
      console.log(profile,'volcano active',await page.textContent('#game-time'))
      await wait(()=>!field())
      assert.deepEqual(errors,[])
      console.log(profile,lang,'volcano targeting, flight and expiry passed')
      await page.close()
      return
    }
    if(process.argv.includes('--hurricane')){
      const button=page.locator('[data-command=hurricane]')
      await button.click({timeout:4000})
      await page.mouse.click(792,400)
      await page.locator('#notice').getByText(/Wasser|water/).waitFor()
      assert.equal(unit('prophet').power,100)
      await page.mouse.move(560,300)
      await page.waitForTimeout(300)
      await snap('water')
      await page.mouse.click(560,300)
      const field=()=>state.disasters?.find(f=>f.caster===unit('prophet').id)
      await wait(()=>field())
      const start=field().x
      await page.getByRole('button',{name:/Hurrikan lenken|Steer hurricane/}).click()
      await page.mouse.click(395,360)
      await wait(()=>Math.abs(field()?.x-start)>1)
      await page.click('#game-time')
      await page.locator('#game-time').getByText(/^\d+(\.\d+)? FPS$/).waitFor()
      console.log(profile,'hurricane active',await page.textContent('#game-time'))
      await snap('hurricane')
      await wait(()=>!field())
      assert.ok(await button.isDisabled())
      assert.deepEqual(errors,[])
      console.log(profile,lang,'water targeting, steering and expiry passed')
      await page.close()
      return
    }
    await page.mouse.click(815,365,{button:'right'})
    await wait(()=>unit('prophet').x!==x)
    await wait(()=>!unit('prophet').order)
    const storm=page.getByRole('button',{name:lang==='de'?/^Feuersturm ·/:/^Firestorm ·/})
    await storm.click({timeout:4000})
    assert.match(await storm.getAttribute('title'),/verbündete Ziele|allied targets/)
    const quake=page.locator('[data-command=quake]')
    assert.match(await storm.getAttribute('title'),/16 m · Radius/)
    await page.mouse.move(110,110)
    await page.mouse.click(110,110)
    await page.locator('#notice').getByText(/Gebäude oder Schiff|building or ship/).waitFor()
    assert.equal(unit('prophet').power,100)
    await snap('invalid-target')
    await page.keyboard.press('Escape')
    await page.locator('#notice').waitFor({state:'hidden'})
    await storm.click()
    await page.mouse.move(925,470)
    await page.waitForTimeout(300)
    await snap('target')
    await page.mouse.click(925,470)
    await wait(()=>unit('prophet').power<100)
    assert.ok(await quake.isDisabled())
    assert.match(await quake.getAttribute('title'),/Fehlende Energie|Missing energy/)
    assert.match(await storm.getAttribute('title'),/Bereit in|Ready in/)
    const burning=()=>state.entities.find(e=>e.burning)
    await wait(()=>burning())
    const first=burning()
    assert.equal(first.maxHp-first.hp,6)
    await wait(()=>burning()?.burning<=20)
    assert.equal(first.hp-burning().hp,6)
    await page.click('#game-time')
    await page.locator('#game-time').getByText(/^\d+(\.\d+)? FPS$/).waitFor()
    console.log(profile,'fire on',first.type,await page.textContent('#game-time'))
    assert.equal(unit('prophet').maxHp,165)
    await snap('storm')
    const fps=await page.evaluate(async()=>{
      const frame=()=>new Promise(requestAnimationFrame)
      const start=await frame()
      let end
      for(let i=0;i<90;i++)end=await frame()
      return 90000/(end-start)
    })
    await wait(()=>!burning())
    await page.locator('[data-command=quake]:enabled').waitFor()
    await quake.click()
    await page.mouse.move(792,400)
    await page.waitForTimeout(300)
    await snap('quake-target')
    await page.mouse.click(792,400)
    await wait(()=>state.disasters?.some(f=>f.kind==='quake'))
    assert.ok(await storm.isDisabled())
    await storm.hover()
    await snap('recovery')
    console.log(profile,'quake active',await page.textContent('#game-time'))
    await wait(()=>!state.disasters)
    assert.deepEqual(errors,[])
    console.log(profile,lang,'prophet 150 → 165 HP, priest',unit('priest').hp,'storm and quake ended',unit('prophet').power,'energy',fps.toFixed(2),'RAF/s')
  }catch(err){
    await snap('failed')
    console.error(errors,state?.tick,temple()?.queue)
    throw err
  }
  await page.close()
}
try{
  if(process.env.PROFILE!=='AoC')await run('EE',1,'de')
  if(process.env.PROFILE!=='EE')await run('AoC',1,'en')
}finally{
  await browser.close()
}
