import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
let state
const errors=[],room='training-'+Date.now()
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
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  await page.addInitScript(installPilot)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')state=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  await page.goto(origin+'/?profile=AoC&stock=deathmatch&startEpoch=3&frameProbe=1&room='+room+'&lang=de')
  await wait(()=>state?.tick>0)
  const map=await page.locator('#map').boundingBox()
  await page.mouse.click(map.x+map.width*.276,map.y+map.height*.575)
  await page.mouse.move(960,475)
  await page.mouse.wheel(0,-920)
  for(const [kind,x] of [['barracks',-20.06677],['archery',-25.1]]){
    await page.evaluate(cmd=>window.play([cmd]),{type:'build',ids:[3,4,5,6],kind,x,z:7.501})
    await wait(()=>state.entities.some(e=>e.type===kind&&e.x===x&&e.buildLeft===0))
  }
  await page.screenshot({path:'build/hud/training-'+new URL(origin).port+'.jpg',quality:94})
  if(process.env.GPU){
    const perf=await page.locator('#world').evaluate(canvas=>new Promise(resolve=>{
      const times=[]
      function frame(){
        times.push(performance.now())
        if(times.length<61)return
        canvas.removeEventListener('earth-render',frame)
        const gl=canvas.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info')
        resolve({fps:Math.round(60000/(times[60]-times[0])),renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)})
      }
      canvas.addEventListener('earth-render',frame)
    }))
    console.log(origin,browser.version(),perf)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
