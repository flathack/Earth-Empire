import {terrainHeight} from '../web/terrain-rules.js'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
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
const profile=process.env.PROFILE||'EE',lang=profile==='EE'?'de':'en'
const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
try{
  await page.goto(origin+'/?room=berth-'+profile+'-'+Date.now()+'&lang='+lang+'&profile='+profile+'&stock=deathmatch&startEpoch=13&mapType=generated&terrainKind=4&mapSize=0&seed=44&frameProbe=1&speed=2')
  await wait(()=>game?.tick>0)
  assert.equal(game.fishing,6)
  const snap=name=>page.screenshot({path:'build/berth-'+profile+'-'+name+'.jpg',quality:94})
  await page.locator('#idle').click()
  await page.locator('button[data-command="dock"]').click()
  const x=-7.95,z=-58.24
  const points=[[x,z],[-3.5,-58.5]].map(([a,b])=>[a,terrainHeight(game.settings,a,b),b])
  await page.mouse.move(960,535)
  await page.mouse.wheel(0,600)
  const [start,end]=await page.evaluate(async points=>{
    const {Scene,Vector3}=await import('three')
    const old=Scene.prototype.onAfterRender
    return new Promise(resolve=>{
      Scene.prototype.onAfterRender=function(renderer,scene,camera){
        old.call(this,renderer,scene,camera)
        if(renderer.getRenderTarget()||!camera.isPerspectiveCamera)return
        Scene.prototype.onAfterRender=old
        resolve(points.map(p=>{
          const v=new Vector3(...p).project(camera)
          return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]
        }))
      }
    })
  },points)
  await page.mouse.move(...start)
  const notice=page.locator('#notice')
  const warning=lang==='de'?/Kein Liegeplatz/:/No berth/
  await page.waitForTimeout(300)
  const fps=await page.locator('#world').evaluate(canvas=>new Promise(resolve=>{
    let frames=0
    const start=performance.now()
    function frame(){
      if(++frames===90){
        canvas.removeEventListener('earth-render',frame)
        resolve(90000/(performance.now()-start))
      }
    }
    canvas.addEventListener('earth-render',frame)
  }))
  console.log('Full HD',fps.toFixed(1),'FPS')
  await snap('preview')
  assert.match(await notice.textContent(),warning)
  await page.mouse.move(...end)
  await page.waitForTimeout(300)
  assert.doesNotMatch(await notice.textContent(),warning)
  await page.keyboard.press('Escape')
  await send({type:'build',ids:[3],kind:'dock',x,z})
  await wait(()=>own('dock')?.buildLeft===0)
  await page.mouse.click(...start)
  const button=page.locator('button[data-command="boat"]')
  await snap('selected')
  await page.locator('button[data-command="boat"][data-blocked="fishingBerth"]').waitFor({timeout:4000})
  assert.ok(await button.isDisabled())
  for(let level=1;level<=3;level++){
    await send({type:'upgrade',ids:[own('dock').id],kind:'boat'})
    await wait(()=>game.players[0].boatLevel===level)
  }
  await page.locator('button[data-command="boat"][data-blocked="fishingBerth"]').waitFor({timeout:4000})
  assert.ok(await button.isDisabled())
  assert.match(await button.getAttribute('title'),lang==='de'?/Kein Fischerboot-Liegeplatz/:/No fishing boat berth/)
  await snap('blocked')
  assert.deepEqual(errors,[])
  console.log(profile,'OK')
}finally{await browser.close()}
