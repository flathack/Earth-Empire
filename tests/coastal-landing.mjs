import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir='build/transport'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const page=await browser.newPage({viewport:{width:1280,height:800}})
const errors=[]
let game
page.on('pageerror',err=>errors.push(err.message))
page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
  const packet=JSON.parse(payload)
  if(packet.type==='state')game=packet.game
  if(packet.type==='error')errors.push(packet.message)
}))
await page.addInitScript(installPilot)
const send=cmd=>page.evaluate(cmd=>window.play([cmd]),cmd)
const hunter=!!process.env.HUNTER,warship=hunter||!!process.env.WARSHIP
const site=hunter?'navalYard':'dock'
const ship=()=>game.entities.find(e=>hunter?e.hunter:warship?e.warRaft:e.transport)
const worker=()=>game.entities.find(e=>e.id===3)
const snap=phase=>page.screenshot({path:dir+'/'+phase+'.jpg',quality:90})
async function wait(condition){
  const limit=Date.now()+25000
  while(!condition()){
    assert.deepEqual(errors,[])
    if(Date.now()>limit)throw Error('Timeout '+condition)
    await page.waitForTimeout(70)
  }
}
const profile=process.env.PROFILE||'AoC'
const url=process.env.EARTH_URL||'http://127.0.0.1:8080'
const map=page.locator('#map')
try{
  await page.goto(url+'/?room=coastal-'+Date.now()+'&profile='+profile+
    '&mapType=generated&terrainKind=1&mapSize=2&seed=42&speed=2'+(warship?'&stock=deathmatch&startEpoch=13':''))
  await wait(()=>game?.tick>0)
  await send({type:'build',ids:[3],kind:site,x:-52.65,z:4.78})
  const dock=()=>game.entities.find(e=>e.type===site)
  await wait(()=>dock()&&!dock().buildLeft)
  await send({type:'train',ids:[dock().id],kind:hunter?'hunter':warship?'warRaft':'transport'})
  await wait(()=>ship())
  if(warship){
    assert.ok(Math.hypot(ship().x-dock().x,ship().z-dock().z)>5)
    const x=hunter?-28:-27
    await send({type:'move',ids:[ship().id],x,z:34})
    await wait(()=>ship().order?.path?.length>0)
    const count=ship().order.path.length
    await snap((hunter?'hunter-':'warship-')+profile)
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    await wait(()=>!ship()?.order&&ship()?.x===x&&ship().z===34)
    assert.deepEqual(errors,[])
    console.log(profile,hunter?'hunter':'warship','arrived after reconnect',count,'waypoints at capture')
  }else{
    await send({type:'board',ids:[3],target:ship().id})
    await wait(()=>ship().passengers.length===1)
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    await map.click({position:{x:45,y:90}})
    await page.waitForTimeout(500)
    await page.mouse.move(640,365)
    await page.mouse.down()
    await page.mouse.move(763,510,{steps:5})
    await page.mouse.up()
    const unload=page.locator('#disembark')
    await unload.waitFor({timeout:5000})
    const position={x:60,y:119}
    if(process.env.MAP_LANDING){
      await unload.click()
      await map.click({position})
    }else{
      await map.click({position})
      await page.waitForTimeout(400)
      await unload.click()
      await page.mouse.click(640,400)
    }
    await wait(()=>ship().order?.type==='land'&&ship().order.path?.length>0)
    const {x,z,path}=ship().order
    await page.locator('#info').getByText(/Uferanfahrt/).waitFor()
    await snap('coast-'+profile)
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    await wait(()=>worker())
    assert.equal(ship().passengers.length,0)
    assert.deepEqual([worker().x,worker().z],[x,z])
    assert.deepEqual(errors,[])
    console.log(profile,'generated landing after reconnect',path.length,'waypoints remaining at capture',x,z)
  }
}catch(error){
  await snap('coast-failure-'+profile)
  throw error
}finally{await browser.close()}
