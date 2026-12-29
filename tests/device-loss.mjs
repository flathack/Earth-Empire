// The playable map still uses WebGL2. Exercise an independent WebGPU device
// with the 200-unit benchmark in the same WASM client, without losing WebGL.
import assert from 'node:assert/strict'
import {launch} from '../tools/bench/launch.js'
const mode=process.argv[2]??'hardware'
if(!['hardware','software'].includes(mode))throw Error('Choose hardware or software')
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await launch(mode,{softwareVulkan:true})
const timeout=setTimeout(()=>browser.close(),90000)
try{
  // Keep the cold-start path available. A driver query can affect Chromium's
  // initialization order, so report explicitly when it was requested.
  if(process.env.GPU_INVENTORY==='1'){
    const cdp=await browser.newBrowserCDPSession()
    try{
      const {gpu}=await cdp.send('SystemInfo.getInfo')
      console.log('GPU inventory before first page',gpu.auxAttributes.glImplementationParts)
    }finally{await cdp.detach()}
  }
  const page=await browser.newPage({viewport:{width:980,height:700}})
  const errors=[],orders=[],connections=[]
  page.on('console',m=>{if(m.text().startsWith('WebGPU device '))console.log(m.text())})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('websocket',socket=>{
    connections.push(socket)
    socket.on('framesent',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='command')orders.push([packet.seq,packet.cmd.type])
    })
  })
  for(const file of ['three.js','scene.js'])
    await page.route(origin+'/bench/'+file,r=>r.fulfill({path:'tools/bench/'+file}))
  await page.route(origin+'/soldier.glb',r=>r.fulfill({path:'tools/bench/soldier.glb'}))
  await page.addInitScript(()=>{
    window.glLosses=0
    addEventListener('webglcontextlost',event=>{
      glLosses++
      console.debug('WebGPU device test lost WebGL context on '+event.target.id+' at '+performance.now())
    },true)
  })
  await page.goto(origin+'/?lite&fps=0.1&room=webgpu-'+Date.now())
  await page.locator('#status').getByText(/online/).waitFor()
  const result=await page.evaluate(async()=>{
    const {batches}=await import('/bench/scene.js')
    const {setup}=await import('/bench/three.js')
    const data=await batches(),canvas=document.createElement('canvas')
    canvas.width=960
    canvas.height=540
    async function draw(){
      const renderer=await setup(canvas,data,true)
      const {vendor,architecture,description,isFallbackAdapter}=renderer.device.adapterInfo
      console.debug('WebGPU device '+[vendor,architecture,isFallbackAdapter?'software':'hardware'].join(' '))
      for(let i=0;i<4;i++){
        renderer.render(.5)
        await renderer.finish()
        await new Promise(requestAnimationFrame)
      }
      renderer.render(.5)
      // Capture the submitted WebGPU frame before the browser presents it.
      // A Canvas2D copy can be empty on Chromium 151 with Vulkan. The source
      // is configured with COPY_SRC by Three.js. 960 * 4 is 256-byte aligned.
      const device=renderer.device
      const texture=canvas.getContext('webgpu').getCurrentTexture()
      const bytesPerRow=canvas.width*4
      const buffer=device.createBuffer({size:bytesPerRow*canvas.height,
        usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
      const encoder=device.createCommandEncoder()
      encoder.copyTextureToBuffer({texture},{buffer,bytesPerRow},[canvas.width,canvas.height])
      device.queue.submit([encoder.finish()])
      await buffer.mapAsync(GPUMapMode.READ)
      const pixels=new Uint8Array(buffer.getMappedRange()).slice()
      buffer.unmap()
      buffer.destroy()
      return {renderer,pixels,adapter:{vendor,architecture,description,isFallbackAdapter}}
    }
    const before=await draw()
    const old=before.renderer.device
    old.destroy()
    const {reason}=await old.lost
    await before.renderer.dispose()
    const after=await draw()
    const result={reason,first:before.adapter,second:after.adapter,changed:old!==after.renderer.device,
      units:data[2].poses.length,shades:new Set(after.pixels).size,
      differentBytes:after.pixels.filter((v,i)=>v!==before.pixels[i]).length,glLosses}
    await after.renderer.dispose()
    return result
  })
  console.log(browser.version(),mode,result)
  assert.equal(result.first.isFallbackAdapter,mode==='software')
  assert.deepEqual(result.first,result.second)
  assert.equal(result.reason,'destroyed')
  assert.equal(result.changed,true)
  assert.equal(result.units,200)
  assert.ok(result.shades>32)
  assert.equal(result.differentBytes,0)
  assert.equal(result.glLosses,0)
  assert.equal(await page.isVisible('#lost'),false)
  assert.deepEqual(orders,[])
  await page.getByRole('button',{name:/Bürger/}).click()
  await page.locator('#stock').getByText('1150').waitFor()
  assert.deepEqual(orders,[[1,'train']])
  assert.equal(connections.length,1)
  assert.deepEqual(errors,[])
}finally{
  clearTimeout(timeout)
  await browser.close()
}
