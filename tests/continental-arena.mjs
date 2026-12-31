import {gunzipSync} from 'node:zlib'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {terrainHeight} from '../web/terrain-rules.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const profile=process.env.PROFILE||'EE'
const room='arena-'+profile+'-'+Date.now()
const url=origin+'/?room='+room+'&profile='+profile+'&stock=deathmatch&speed=2&count=2&frameProbe=1&mapType=generated&terrainKind=3&mapSize=8&startEpoch=14&seed=42'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[],orders=[]
const arena=g=>g?.entities.find(e=>e.type==='colosseum')
async function wait(fn){
  const deadline=Date.now()+170000
  while(!fn()){
    assert.deepEqual(errors,[])
    if(Date.now()>deadline)throw Error('Timeout '+fn)
    await new Promise(resolve=>setTimeout(resolve,100))
  }
}
async function join(){
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const client={page}
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',socket=>{
    client.socket=socket
    socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type==='state'&&client.socket===socket){client.game=packet.game;client.source=socket}
    })
    socket.on('framesent',({payload})=>{
      const {cmd}=JSON.parse(payload)
      if(cmd?.type==='build')orders.push(cmd)
    })
  })
  await page.goto(url)
  await wait(()=>client.game?.tick>0)
  assert.equal(client.game.wonders,2)
  return client
}
try{
  await mkdir('build/continental',{recursive:true})
  const host=await join(),guest=await join(),{page}=host
  await page.bringToFront()
  const snap=name=>page.screenshot({path:'build/continental/'+profile+'-arena-'+name+'.jpg',quality:94})
  await page.locator('#idle').click()
  for(let i=0;i<3;i++)await page.locator('#idle').click({modifiers:['Shift']})
  await page.locator('button[data-command="wonders"]').click()
  await page.locator('button[data-wonder="colosseum"]').click()
  const {settings}=host.game
  const x=-653.59,z=-1.59
  const points=[[x,terrainHeight(settings,x,z),z]]
  await page.mouse.move(960,535)
  await page.mouse.wheel(0,1390)
  const [start]=await page.evaluate(async points=>{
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
  await page.waitForTimeout(300)
  await snap('preview')
  await page.mouse.click(...start)
  await wait(()=>orders.length)
  await wait(()=>arena(host.game)?.buildLeft>0)
  assert.equal(arena(host.game).arena,2)
  await snap('foundation')
  console.log(orders[0])
  await wait(()=>arena(host.game)?.buildLeft===0)
  const built=arena(host.game)
  assert.ok(Math.abs(built.x-x)<.25&&Math.abs(built.z-z)<.25)
  assert.equal(built.arena,2)
  assert.equal(arena(guest.game),undefined)
  await page.mouse.click(...start)
  await page.waitForTimeout(300)
  await snap('complete')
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
  const tick=host.game.tick
  const previous=host.source
  await page.reload()
  await wait(()=>host.source!==previous&&host.game.tick>tick&&arena(host.game)?.id===built.id)
  assert.equal(arena(host.game).arena,2)
  assert.equal(host.game.wonders,2)
  assert.deepEqual(errors,[])
  console.log(browser.version(),room,'construction, fog and reconnect passed')
}finally{await browser.close()}
