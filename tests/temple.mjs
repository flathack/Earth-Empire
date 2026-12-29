import {inspectSelection} from './helpers/hud-layout.js'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/temple'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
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
    const storm=page.getByRole('button',{name:lang==='de'?/^Sturm ·/:/^Storm ·/})
    await storm.click({timeout:4000})
    await page.mouse.click(792,400)
    await wait(()=>unit('prophet').power<100)
    await wait(()=>state.disasters?.length===1)
    assert.equal(state.disasters[0].kind,'storm')
    assert.equal(unit('prophet').maxHp,165)
    await snap('storm')
    const fps=await page.evaluate(async()=>{
      const frame=()=>new Promise(requestAnimationFrame)
      const start=await frame()
      let end
      for(let i=0;i<90;i++)end=await frame()
      return 90000/(end-start)
    })
    await wait(()=>!state.disasters)
    assert.deepEqual(errors,[])
    console.log(profile,lang,'prophet 150 → 165 HP, priest',unit('priest').hp,'storm ended',unit('prophet').power,'energy',fps.toFixed(2),'FPS')
  }catch(err){
    await snap('failed')
    console.error(errors,state?.tick,temple()?.queue)
    throw err
  }
  await page.close()
}
try{
  await run('EE',1,'de')
  await run('AoC',1,'en')
}finally{
  await browser.close()
}
