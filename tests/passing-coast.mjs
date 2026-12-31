import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const profile=process.env.PROFILE||'EE',lang=profile==='EE'?'de':'en'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
await page.addInitScript(installPilot)
const errors=[]
let game,active
page.on('pageerror',err=>errors.push(err.message))
page.on('websocket',socket=>{
  active=socket
  socket.on('framereceived',({payload})=>{
    if(active!==socket)return
    const packet=JSON.parse(payload)
    if(packet.type==='state')game=packet.game
    if(packet.type==='error')errors.push(packet.message)
  })
})
const send=cmd=>page.evaluate(cmd=>window.play([cmd]),cmd)
async function wait(condition){
  const limit=Date.now()+35000
  while(!condition()){
    assert.deepEqual(errors,[])
    if(Date.now()>limit)throw Error('Timeout '+condition+' tick '+game?.tick)
    await page.waitForTimeout(70)
  }
}
const dock=()=>game.entities.find(e=>e.type==='dock'&&e.owner===0)
const boats=()=>game.entities.filter(e=>e.type==='boat'&&e.owner===0)
const first=()=>boats()[0]
const kind=process.env.FERRY?'transport':'boat'
const fishing=kind==='boat'&&process.env.FISHING
try{
  await page.goto(origin+'/?room=passing-'+profile+'-'+Date.now()+'&lang='+lang+'&profile='+profile+
    '&mapType=generated&terrainKind=1&mapSize=2&seed=42&speed=2&stock=deathmatch&startEpoch=13')
  await wait(()=>game?.tick>0)
  assert.equal(game.shoreSites,5)
  await send({type:'build',ids:[3],kind:'dock',x:-52.65,z:4.78})
  await wait(()=>dock()&&!dock().buildLeft)
  const ids=[dock().id]
  await send({type:'train',ids,kind})
  await wait(()=>first())
  const move=x=>send({type:'move',ids:[first().id],x,z:4.78})
  await move(-33)
  await wait(()=>first().x===-33&&!first().order)
  await send({type:'train',ids,kind})
  const second=()=>boats()[1]
  await wait(()=>second())
  const school=()=>game.entities.find(e=>e.type==='fish')
  const food=()=>game.players[0].food
  const initial=food(),stock=school()?.hp
  if(fishing){
    assert.equal(game.fishing,7)
    await send({type:'gather',ids:[first().id,second().id],target:school().id})
  }else if(kind==='transport'){
    await send({type:'move',ids:[first().id,second().id],x:-18,z:4.78})
    await wait(()=>first().x===-18&&!first().order&&second().order?.x===-18)
    await move(-42)
  }else await send({type:'move',ids:[second().id],x:-18,z:4.78})
  await wait(()=>fishing?boats().some(e=>e.order?.path?.length):second().order?.path?.length)
  const tick=game.tick
  await page.reload()
  await page.locator('#status').getByText(/online/).waitFor()
  if(fishing){
    await wait(()=>game.tick>tick&&food()>=initial+40)
    assert.equal(food()-initial+first().load+second().load+school().hp,stock)
    assert.ok(Math.hypot(first().x-second().x,first().z-second().z)>=3.32-1e-8)
  }else{
    await wait(()=>game.tick>tick&&!second().order&&!first().order)
    assert.deepEqual([second().x,second().z],[-18,4.78])
    assert.deepEqual([first().x,first().z],[kind==='transport'?-42:-33,4.78])
  }
  assert.deepEqual(errors,[])
  console.log(profile,'reconnected during diversion at',tick,'arrived by',game.tick)
}finally{await browser.close()}
