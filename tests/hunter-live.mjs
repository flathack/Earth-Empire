import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[],states=[],pages=[],room='hunter-'+Date.now()
const find=(i,owner,type)=>states[i]?.entities.find(e=>e.type===type&&e.owner===owner)
const boat=i=>find(i,i,'boat')
const send=(i,cmd)=>pages[i].evaluate(cmd=>window.play([cmd]),cmd)
async function wait(condition){
  const limit=Date.now()+60000
  while(!condition()){
    assert.deepEqual(errors,[])
    if(Date.now()>limit)throw Error('Timeout '+condition)
    await new Promise(resolve=>setTimeout(resolve,100))
  }
}
try{
  await mkdir('build/hud',{recursive:true})
  for(const i of [0,1]){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    pages.push(page)
    await page.addInitScript(installPilot)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='state')states[i]=packet.game
      if(packet.type==='error')errors.push(packet.message)
    }))
    await page.goto(origin+'/?profile=AoC&stock=deathmatch&startEpoch=10&room='+room+'&lang='+(i?'en':'de'))
    await wait(()=>states[i]?.tick>0)
    const ids=states[i].entities.filter(e=>e.type==='villager'&&e.owner===i).map(e=>e.id)
    await send(i,{type:'build',ids,kind:'navalYard',x:i?-16.6:-12.12345,z:i?-4.24:4.23891})
  }
  await Promise.all(pages.map(async(_,i)=>{
    const yard=()=>find(i,i,'navalYard')
    await wait(()=>yard()?.buildLeft===0)
    await send(i,{type:'train',ids:[yard().id],kind:'hunter'})
    await wait(()=>boat(i)?.hunter)
  }))
  const contact=()=>find(0,1,'boat')&&find(1,0,'boat')
  await wait(contact)
  const [a,b]=[boat(0).id,boat(1).id]
  await send(1,{type:'move',ids:[b],x:-23,z:-1})
  await wait(()=>!find(0,1,'boat')&&!find(1,0,'boat'))
  console.log(room,'hidden',states[0].tick)
  await send(1,{type:'move',ids:[b],x:-16,z:-1})
  await wait(contact)
  await wait(()=>!boat(1).order)
  const [page]=pages
  await page.bringToFront()
  const map=page.locator('#map'),box=await map.boundingBox()
  await map.click({position:{x:box.width*.36,y:box.height*.5}})
  await page.mouse.move(960,540)
  await page.mouse.wheel(0,-920)
  await send(0,{type:'attack',ids:[a],target:b})
  await wait(()=>boat(1)?.hp<1000)
  await send(1,{type:'attack',ids:[b],target:a})
  await wait(()=>boat(0)?.hp<1000)
  await page.screenshot({path:'build/hud/hunter-duel.jpg',quality:94})
  const tick=states[1].tick
  await pages[1].reload()
  await wait(()=>states[1].tick>tick&&boat(1)?.id===b)
  await wait(()=>!boat(1))
  assert.ok(boat(0).hp>0)
  assert.deepEqual(errors,[])
  console.log('Sunk',b,states[1].tick)
}finally{await browser.close()}
