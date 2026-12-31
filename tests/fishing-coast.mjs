import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'

// Public commands and filtered server snapshots only. Keep the saved partial
// cargo through a reconnect and follow it with an automatic full delivery.
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1280,height:800}})
await page.addInitScript(installPilot)
let game
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
  const packet=JSON.parse(payload)
  if(packet.type==='state')game=packet.game
  if(packet.type==='error')errors.push(packet.message)
}))
const send=cmd=>page.evaluate(cmd=>window.play([cmd]),cmd)
async function wait(condition){
  const limit=Date.now()+45000
  while(!condition()){
    assert.deepEqual(errors,[])
    if(Date.now()>limit)throw Error('Timeout '+condition)
    await page.waitForTimeout(70)
  }
}
const own=type=>game?.entities.find(e=>e.type===type&&e.owner===0)
const boat=()=>own('boat')
const food=()=>game.players[0].food
const motor=process.env.MOTOR_PROFILE
const rank=Number(process.env.BOAT_LEVEL??3)
const profile=motor||'AoC'
const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
try{
  await page.goto(origin+'/?room=fish-coast-'+profile+'-'+Date.now()+'&profile='+profile+'&mapType=generated&terrainKind=1&mapSize=2&seed=42'+(motor?'&stock=deathmatch&startEpoch=13&speed=2':''))
  await wait(()=>game?.tick>0)
  assert.equal(game.settings.terrainVersion,4)

  await send({type:'build',ids:[3],kind:'dock',x:-52.65,z:4.78})
  await wait(()=>own('dock')?.buildLeft===0)
  const dock=own('dock').id
  if(motor){
    assert.equal(game.fishing,6)
    for(let level=1;level<=rank;level++){
      await send({type:'upgrade',ids:[dock],kind:'boat'})
      await wait(()=>game.players[0].boatLevel===level)
    }
  }
  await send({type:'train',ids:[dock],kind:'boat'})
  await wait(()=>boat())
  const initial=food()
  if(motor){
    assert.equal(boat().level??0,rank)
    assert.ok(Math.abs(boat().x+47.49)<1e-8)
  }
  const {id,hp}=game.entities.find(e=>e.type==='fish')
  const school=()=>game.entities.find(e=>e.id===id)
  const ids=[boat().id],gather={type:'gather',ids,target:id}
  await send(gather)
  await wait(()=>boat().load>=4)
  await send({type:'stop',ids})
  await wait(()=>!boat().order)
  const partial=boat().load
  assert.ok(partial>=4&&partial<20)
  assert.equal(school().hp+partial,hp)
  const tick=game.tick
  await page.reload()
  await page.locator('#status').getByText(/online/).waitFor()
  await wait(()=>game.tick>tick&&boat()?.id===ids[0])
  assert.equal(boat().load,partial)
  await send({type:'unload',ids,target:dock})
  await wait(()=>!boat().load&&food()===initial+partial)
  assert.equal(boat().order,null)
  await send(gather)
  if(motor){
    await wait(()=>boat().order?.returning&&Math.abs(boat().order.portX+47.49)<1e-8)
    const returning=game.tick
    assert.equal(boat().load,20)
    assert.equal(food(),initial+partial)
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    await wait(()=>game.tick>returning&&boat()?.id===ids[0])
    assert.equal(food()-initial+boat().load+school().hp,hp)
    console.log(profile,'reconnected on return',returning,game.tick)
  }
  await wait(()=>food()>initial+partial)
  assert.equal(food(),initial+partial+20)
  assert.equal(food()-initial+boat().load+school().hp,hp)
  if(motor){
    // Approach the same diagonal construction site as the replay regression.
    await send({type:'move',ids,x:-47.49,z:4.78})
    await wait(()=>!boat().order&&Math.abs(boat().x+47.49)<1e-8)
    assert.equal(game.shoreSites,1)
    await send({type:'move',ids,x:-47.68,z:-7.1})
    await wait(()=>boat().order?.type==='move'&&boat().z<4)
    await send({type:'build',kind:'house',ids:[3],x:-50.7,z:-7.9})
    await wait(()=>game.entities.some(e=>e.type==='house'&&e.owner===0&&e.x===-50.7)&&!boat().order)
    assert.ok(Math.hypot(boat().x+50.7,boat().z+7.9)>=1.65+1.66)
    console.log(profile,'house reserved turn',boat().x,boat().z)
    await send({type:'move',ids,x:-47.49,z:4.78})
    await wait(()=>!boat().order&&Math.abs(boat().x+47.49)<1e-8)
    await send({type:'build',kind:'dock',ids:[3],x:-51.5,z:-1.5})
    await wait(()=>game.entities.some(e=>e.type==='dock'&&e.owner===0&&e.id!==dock))
    await send({type:'move',ids,x:-46.5,z:-9})
    await wait(()=>boat().order?.type==='move'&&boat().z<3.1)
    assert.ok(Math.abs(boat().x+47)<.08)
    const detour=game.tick
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    await wait(()=>game.tick>detour&&boat()?.id===ids[0])
    await wait(()=>!boat().order)
    assert.deepEqual([boat().x,boat().z],[-46.5,-9])
    console.log(profile,'pier detour after reconnect',detour,game.tick)
  }
  assert.deepEqual(errors,[])
  console.log(profile,'coast',game.tick,'ticks, manual',partial,'automatic',20)
}finally{await browser.close()}
