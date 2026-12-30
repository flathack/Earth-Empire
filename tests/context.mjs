import {graphicsProbe} from '../tools/graphics-probe.mjs'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const modes={
  software:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  default:[],
  vulkan:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']
}
const mode=process.argv[2]??'software'
if(!Object.hasOwn(modes,mode))throw Error('Choose software, default or vulkan')
const args=modes[mode],lite=mode==='software'||!!process.env.LITE
const large=process.env.LARGE==='1'
const views=large?[['normal',0],['detail',-1150],['overview',700]]:[['normal',0],['normal',0]]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args,headless:!process.env.PROFILE_HEADED})
try{
  const page=await browser.newPage({viewport:{width:800,height:600}})
  const probe=await graphicsProbe(browser,page,args)
  const errors=[],orders=[],connections=[]
  page.on('websocket',socket=>connections.push(socket))
  page.on('websocket',socket=>socket.on('framesent',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='command'||packet.type==='flare')orders.push([packet.seq??0,packet.cmd?.type??packet.type])
  }))
  page.on('pageerror',e=>errors.push(e.message))
  // Read the same camera coordinates as spatial audio without a production test API.
  await page.route('**/main.js',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:await response.text()+'\nwindow.readCamera=scene.listener'})
  })
  const mapQuery=large?'mapType=generated&terrainKind=1&mapSize=7&seed=42&':''
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?'+mapQuery+(lite?'lite&':'')+'fps=0.1&room=context-'+Date.now())
  await page.locator('#status').getByText(/online/).waitFor({state:'attached'})
  const renderer=await page.evaluate(()=>{
    const canvas=document.getElementById('world'),gl=canvas.getContext('webgl2')
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    return gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
  })
  console.log({renderer,lite,large,version:browser.version(),args})
  if(mode==='vulkan'&&process.env.REQUIRE_NVIDIA)assert.match(renderer,/NVIDIA/)
  if(mode==='software')assert.match(renderer,/swiftshader/i)
  const citizen=page.locator('#actions button').filter({hasText:/Bürger/})
  let previousWheel=0
  for(let i=0;i<views.length;i++){
    const [viewName,wheel]=views[i]
    if(wheel!==previousWheel){
      await page.mouse.move(400,300)
      await page.locator('#world').dispatchEvent('wheel',{deltaY:wheel-previousWheel,deltaMode:0})
      previousWheel=wheel
    }
    // Start a real rally gesture, then keep the pointer down until recovery.
    await page.mouse.move(350,255)
    await page.mouse.down({button:'right'})
    await citizen.evaluate(button=>{
      const canvas=document.getElementById('world')
      const lost=document.getElementById('lost')
      window.recovery={captured:[]}
      window.tryInput=stage=>{
        const before=readCamera()
        canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:250}))
        const map=document.getElementById('map')
        const {left,top}=map.getBoundingClientRect()
        map.dispatchEvent(new MouseEvent('click',{clientX:left+10,clientY:top+10}))
        const after=readCamera()
        if(before.distance!==after.distance)recovery.captured.push([stage,'zoom'])
        if(before.x!==after.x||before.z!==after.z)recovery.captured.push([stage,'map'])
        for(const key of ['w','v']){
          const event=new KeyboardEvent('keydown',{key,code:'Key'+key.toUpperCase(),cancelable:true,bubbles:true})
          if(!document.body.dispatchEvent(event))recovery.captured.push([stage,key])
        }
      }
      canvas.addEventListener('webglcontextrestored',()=>{
        tryInput('restoring')
        recovery.blocked=!lost.hidden&&document.getElementById('actions').inert&&
          document.getElementById('production-queue').inert&&
          document.getElementById('navigation').inert
        button.dispatchEvent(new MouseEvent('click'))
        const observer=new MutationObserver(()=>{
          if(!lost.hidden)return
          observer.disconnect()
          // Sample the frame before the browser discards the drawing buffer.
          const probe=document.createElement('canvas').getContext('2d')
          probe.drawImage(canvas,0,0,96,72)
          recovery.shades=new Set(probe.getImageData(0,0,96,72).data).size
        })
        observer.observe(lost,{attributes:true,attributeFilter:['hidden']})
      },{once:true})
      window.loss=canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
      loss.loseContext()
      tryInput('before-event')
      // The WebGL loss event itself is asynchronous.
      button.dispatchEvent(new MouseEvent('click'))
    })
    await page.locator('#lost').waitFor()
    assert.equal(await page.locator('#actions').evaluate(el=>el.inert),true)
    assert.equal(await page.locator('#production-queue').evaluate(el=>el.inert),true)
    assert.equal(await page.locator('#navigation').evaluate(el=>el.inert),true)
    await page.evaluate(()=>tryInput('lost'))
    await citizen.dispatchEvent('click')
    await page.locator('#map').dispatchEvent('contextmenu',{clientX:80,clientY:80})
    assert.deepEqual(orders,[])
    await page.evaluate(()=>window.loss.restoreContext())
    await page.locator('#lost').waitFor({state:'hidden'})
    await page.mouse.up({button:'right'})
    const recovery=await page.evaluate(()=>window.recovery)
    assert.deepEqual(recovery.captured,[])
    assert.ok(recovery.blocked&&recovery.shades>32,JSON.stringify({viewName,recovery}))
    console.log('Restored',i+1,viewName,recovery)
    assert.deepEqual(orders,[])
  }
  const before=await page.evaluate(()=>readCamera())
  await page.locator('#world').dispatchEvent('wheel',{deltaY:-250})
  await page.locator('#map').click({position:{x:10,y:10}})
  const after=await page.evaluate(()=>readCamera())
  assert.ok(after.distance<before.distance)
  assert.ok(after.x!==before.x||after.z!==before.z)
  await page.keyboard.press('v')
  await page.locator('#stock').getByText('1150').waitFor()
  assert.deepEqual(orders,[[1,'train']])
  assert.equal(connections.length,1)
  assert.deepEqual(errors,[])
  // Recovery is a success for the game, but invalidates a GPU measurement.
  assert.deepEqual(probe.report.events,Array(views.length).fill(['webglcontextlost','webglcontextrestored']).flat())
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
