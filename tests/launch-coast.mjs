import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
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
try{
  await mkdir('build',{recursive:true})
  await page.goto(origin+'/?room=launch-'+profile+'-'+Date.now()+'&lang='+lang+'&profile='+profile+
    '&mapType=generated&terrainKind=1&mapSize=2&seed=42&speed=2&stock=deathmatch&startEpoch=13')
  await wait(()=>game?.tick>0)
  assert.equal(game.shoreSites,4)
  await send({type:'build',ids:[3],kind:'dock',x:-52.65,z:4.78})
  await wait(()=>dock()&&!dock().buildLeft)
  const ids=[dock().id]
  await send({type:'train',ids,kind:'boat'})
  await wait(()=>first())
  const move=x=>send({type:'move',ids:[first().id],x,z:4.78})
  await move(-45.65)
  await wait(()=>first().x===-45.65)
  await send({type:'train',ids,kind:'transport'})
  await wait(()=>dock().queue[0]?.left===1)
  const tick=game.tick,wood=game.players[0].wood
  await page.reload()
  await page.locator('#status').getByText(/online/).waitFor()
  await wait(()=>game.tick>=tick+10)
  assert.equal(boats().length,1)
  assert.equal(dock().queue[0].left,1)
  await page.locator('#map').click({position:{x:43,y:90}})
  await page.waitForTimeout(400)
  const point=await page.evaluate(async({x,z})=>{
    const {Scene,Vector3}=await import('three')
    const old=Scene.prototype.onAfterRender
    return new Promise(resolve=>{
      Scene.prototype.onAfterRender=function(renderer,scene,camera){
        old.call(this,renderer,scene,camera)
        if(renderer.getRenderTarget()||!camera.isPerspectiveCamera)return
        Scene.prototype.onAfterRender=old
        const v=new Vector3(x,.3,z).project(camera)
        resolve([(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2])
      }
    })
  },dock())
  await page.mouse.click(...point)
  const hint=lang==='de'?'Ausfahrt freihalten':'Keep the berth clear'
  await page.locator('#info').filter({hasText:hint}).waitFor({timeout:4000})
  assert.ok((await page.locator('#production-queue li').first().getAttribute('title')).includes(hint))
  const fps=await page.evaluate(async()=>{
    const frames=[]
    while(frames.length<61)frames.push(await new Promise(requestAnimationFrame))
    return Math.round(60000/(frames.at(-1)-frames[0]))
  })
  console.log(profile,browser.version(),'1920x1080',fps,'FPS')
  assert.equal(boats().length,1)
  await page.screenshot({path:'build/launch-'+profile+'.jpg',quality:94})
  await move(-39.25)
  await wait(()=>!dock().queue.length)
  assert.equal(boats().length,2)
  const ferry=boats().find(e=>e.transport)
  assert.ok(Math.hypot(first().x-ferry.x,first().z-ferry.z)>=4.51-1e-8)
  assert.equal(game.players[0].wood,wood)
  assert.deepEqual(errors,[])
  console.log(profile,'waiting at',tick,'launched after reconnect',game.tick)
}finally{await browser.close()}
