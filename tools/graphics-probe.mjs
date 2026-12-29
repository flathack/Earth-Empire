// Observe creation and loss before the renderer starts, including losses that
// Three.js restores between two measurements. Never trigger a GPU query at startup.
export async function graphicsProbe(browser,page,args){
  const report={chromium:browser.version(),args,events:[],complete:false}
  page.on('crash',()=>report.events.push('crash'))
  page.on('console',message=>{
    if(message.type()==='debug'&&message.text().startsWith('webgl-event '))
      report.events.push(message.text().slice('webgl-event '.length))
  })
  await page.addInitScript(()=>{
    for(const name of ['webglcontextcreationerror','webglcontextlost','webglcontextrestored'])
      window.addEventListener(name,()=>console.debug('webgl-event '+name),true)
  })
  async function check(selector){
    const {device,lost}=await page.evaluate(selector=>{
      const gl=document.querySelector(selector).getContext('webgl2')
      const ext=gl?.getExtension('WEBGL_debug_renderer_info')
      return {device:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),lost:gl?.isContextLost()}
    },selector)
    report.device??=device
    if(lost||report.events.length)throw Error('WebGL failure at '+report.stage+' '+report.events.join(', '))
    if(!device||device!==report.device)throw Error('Unknown or changed renderer')
    if(process.env.REQUIRE_AMD&&!/AMD.*(RADV|radeonsi)/i.test(device))throw Error('Expected AMD graphics, got '+device)
  }
  async function inventory(){
    const cdp=await browser.newBrowserCDPSession()
    try{
      const {gpu}=await cdp.send('SystemInfo.getInfo')
      report.angle=gpu.auxAttributes.glImplementationParts
      report.compositing=gpu.featureStatus.gpu_compositing
      report.webgl=gpu.featureStatus.webgl
    }finally{await cdp.detach()}
  }
  return {report,check,inventory}
}
