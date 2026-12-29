import {graphicsProbe} from '../tools/graphics-probe.mjs'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const args=['--enable-unsafe-swiftshader']
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args})
try{
  const page=await browser.newPage({viewport:{width:800,height:600}})
  const probe=await graphicsProbe(browser,page,args)
  const errors=[],orders=[]
  page.on('websocket',socket=>socket.on('framesent',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='command')orders.push(packet.cmd.type)
  }))
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?lite&fps=0.1&room=context-'+Date.now())
  await page.locator('#status').getByText(/online/).waitFor({state:'attached'})
  await page.evaluate(()=>{
    window.loss=document.getElementById('world').getContext('webgl2').getExtension('WEBGL_lose_context')
    window.loss.loseContext()
  })
  await page.locator('#lost').waitFor()
  assert.equal(await page.locator('#actions').evaluate(el=>el.inert),true)
  // Exercise the send guard independently of the overlay and inert flag.
  const citizen=page.locator('#actions button').filter({hasText:/Bürger/})
  await citizen.dispatchEvent('click')
  await page.locator('#map').dispatchEvent('contextmenu',{clientX:80,clientY:80})
  assert.deepEqual(orders,[])
  await page.evaluate(()=>window.loss.restoreContext())
  await page.locator('#lost').waitFor({state:'hidden'})
  await page.getByRole('button',{name:/Bürger/}).click()
  await page.locator('#stock').getByText('1150').waitFor()
  assert.deepEqual(orders,['train'])
  assert.deepEqual(errors,[])
  // Recovery is a success for the game, but invalidates a GPU measurement.
  assert.deepEqual(probe.report.events,['webglcontextlost','webglcontextrestored'])
  await assert.rejects(probe.check('#world'),/WebGL failure/)
  await page.close()
  const fresh=await browser.newPage({viewport:{width:980,height:700}})
  const sockets=[]
  fresh.on('websocket',socket=>sockets.push(socket))
  await fresh.addInitScript(()=>{
    localStorage.setItem('language','en')
    if(sessionStorage.getItem('tried'))return
    sessionStorage.setItem('tried','1')
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      return kind==='webgl2'?null:get.call(this,kind,...args)
    }
  })
  const room='retry-'+Date.now()
  await fresh.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?fps=0.1&room='+room)
  await fresh.locator('#lost').getByText(/Could not start 3D view/).waitFor()
  assert.equal(sockets.length,0)
  await fresh.getByRole('button',{name:'Reload at reduced resolution'}).click()
  await fresh.locator('#status').getByText(/online/).waitFor()
  const params=new URL(fresh.url()).searchParams
  assert.equal(params.get('room'),room)
  assert.equal(params.get('lite'),'1')
  assert.equal(sockets.length,1)
  console.log('Context recovered, orders guarded and initial creation failure retried')
}finally{await browser.close()}
