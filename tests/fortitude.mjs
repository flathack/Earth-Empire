import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
async function run(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(installPilot)
  await page.addInitScript(language=>localStorage.setItem('language',language),lang)
  let state
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')state=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  const find=type=>state?.entities.find(e=>e.type===type&&e.owner===0)
  async function wait(condition){
    for(let i=0;i<600;i++){
      assert.deepEqual(errors,[])
      if(condition())return
      await page.waitForTimeout(50)
    }
    throw Error('Timeout '+condition)
  }
  const send=(...orders)=>page.evaluate(batch=>window.play(batch),orders)
  try{
    await page.goto(origin+'/?profile=AoC&startEpoch=15&stock=deathmatch&room=fortitude-'+lang+'-'+Date.now())
    await wait(()=>find('villager'))
    const crew=state.entities.filter(e=>e.type==='villager'&&e.owner===0).map(e=>e.id)
    await send({type:'build',ids:crew,kind:'temple',x:-10.125,z:8.25})
    await wait(()=>find('temple')?.buildLeft===0)
    const ids=[find('temple').id]
    await send({type:'move',ids:crew,x:-25,z:18},{type:'train',ids,kind:'prophet'})
    await wait(()=>find('prophet'))
    const {id,x,z}=find('prophet')
    await page.locator('#map').click({position:{x:Math.round(86+1.72*x),y:Math.round(86+1.72*z)}})
    await page.waitForTimeout(350)
    await page.mouse.move(600,320)
    await page.mouse.down()
    await page.mouse.move(680,420,{steps:5})
    await page.mouse.up()
    const volcano=page.locator('[data-command=volcano]')
    await volcano.waitFor({timeout:4000})
    await send({type:'invoke',ids:[id],kind:'volcano',x:x+19,z},
      {type:'research',ids,kind:'prophetHp4'})
    await wait(()=>find('temple').queue[0]?.kind==='prophetHp4')
    const title=await volcano.getAttribute('title')
    assert.match(title,lang==='de'?/Bereit in 3[2345] s/:/Ready in 3[2345] s/)
    await send({type:'cancel',ids,kind:'prophetHp4'})
    await wait(()=>!find('temple').queue.length)
    const cancelled=await volcano.getAttribute('title')
    assert.match(cancelled,lang==='de'?/Bereit in (4[789]|50) s/:/Ready in (4[789]|50) s/)
    assert.deepEqual(errors,[])
    console.log(lang,title,cancelled)
  }finally{await page.close()}
}
try{for(const lang of ['de','en'])await run(lang)}finally{await browser.close()}
