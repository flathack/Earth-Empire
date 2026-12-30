import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame,command} from '../src/sim.js'
import {recordFrom,replayCursor} from '../src/replay.js'
import {playerView,updateVision} from '../src/visibility.js'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/archer'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.GPU==='1'?['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  const html=await (await page.request.get(origin)).text()
  await page.route(origin+'/__bow',route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">'+html.match(/<script type="importmap">.*?<\/script>/s)[0]+
    '<body style="margin:0;overflow:hidden"><canvas id="world"></canvas><canvas id="map" width="172" height="172" hidden></canvas>'}))
  await page.goto(origin+'/__bow')
  console.log(browser.version(),await page.evaluate(async()=>{
    const {view}=await import('/view.js')
    const {Scene}=await import('three')
    const canvas=document.querySelector('#world')
    const client=await view(canvas,document.querySelector('#map'))
    let scene
    const original=Scene.prototype.onAfterRender
    Scene.prototype.onAfterRender=function(renderer,s,camera){
      original.call(this,renderer,s,camera)
      if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera)scene=this
    }
    const frame=()=>new Promise(requestAnimationFrame)
    window.seek=async({game,id,time,reset})=>{
      if(reset)client.reset()
      client.playbackTime(game.tick,0)
      client.sync(game,[],[])
      await (await import("/mount-finishes.js")).finishesReady()
      client.center.set(-1.6,0,0)
      client.playbackTime(time,0)
      await frame();await frame()
      const unit=scene.children.find(n=>n.userData.id===id)
      const model=unit.userData.rider??unit
      const grip=model.children[2].children[1].children[0].children[0]
      const arrow=grip.children[3]
      return {draw:-arrow.position.z,nocked:arrow.scale.y===1}
    }

    window.liveShot=async({game,id})=>{
      client.reset()
      client.playbackTime()
      game.settings.speed=2
      client.sync(game,[],[])
      await frame()
      const unit=scene.children.find(n=>n.userData.id===id)
      return [unit.userData.shotCycle.cycle,unit.userData.shot.target]
    }
    const gl=canvas.getContext('webgl2')
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  }))
  await page.mouse.move(960,540)
  let distance=38
  for(const [unit,startEpoch] of [['cavalry-archer',6],['elephant-archer',4],['chariot-archer',4],['bowman',4]]){
    const game=createGame(2,{profile:'EE',startEpoch,stock:'deathmatch'})
    const shooter=game.entities.find(e=>e.type==='soldier'&&e.owner===0)
    const target=game.entities.find(e=>e.type==='villager'&&e.owner===1)
    equip(shooter,catalogue('EE').byId.get(unit))
    Object.assign(shooter,{x:-2,z:0})
    Object.assign(target,{x:2,z:0})
    assert.equal(command(game,0,{type:'attack',ids:[shooter.id],target:target.id}),null)
    const cursor=replayCursor(recordFrom(game,updateVision(game)))
    async function seek(time,reset=false){
      const {game,fog}=cursor(Math.floor(time))
      return page.evaluate(input=>window.seek(input),{game:playerView(game,0,fog[0]),id:shooter.id,time,reset})
    }
    const desired=unit==='elephant-archer'?14:unit==='cavalry-archer'?9.5:8
    await page.locator('#world').dispatchEvent('wheel',{deltaY:Math.log(desired/distance)*1000})
    distance=desired
    const first=await seek(1,true)
    assert.equal(first.nocked,false)
    const released=await seek(1.35)
    assert.ok(released.draw<first.draw)
    await page.screenshot({path:dir+'/'+unit+'-flight.png'})
    const rest=await seek(2)
    assert.equal(rest.nocked,false)
    const half=await seek(3)
    assert.ok(half.nocked&&half.draw>rest.draw)
    const full=await seek(4.9)
    assert.ok(full.nocked&&full.draw>half.draw)
    await page.screenshot({path:dir+'/'+unit+'-draw.png'})
    assert.deepEqual(await seek(5),first)
    assert.deepEqual(await seek(3),half)
    assert.deepEqual(await seek(3,true),half)
    const firstFrame=cursor(1)
    const live=await page.evaluate(input=>window.liveShot(input),{
      game:playerView(firstFrame.game,0,firstFrame.fog[0]),id:shooter.id
    })
    assert.deepEqual(live,[200,target.id])
    console.log(unit,rest,half,full)
  }
  console.log('fps',await page.evaluate(async()=>{
    const stamps=[]
    while(stamps.length<61)stamps.push(await new Promise(requestAnimationFrame))
    return Math.round(60000/(stamps[60]-stamps[0]))
  }))
  assert.deepEqual(errors,[])
}finally{await browser.close()}
