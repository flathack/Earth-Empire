import assert from 'node:assert/strict'
import {launch} from '../tools/bench/launch.js'

// Isolate the fog pass. The 12 km equatorial trail crosses both the
// longitude seam and the current camera's view, including its edge sectors.
const browser=await launch(process.env.GPU?'hardware':'software')
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto((process.env.EARTH_URL??'http://127.0.0.1:8080')+'/planet.html?atlas=1')
  const result=await page.evaluate(async()=>{
    const T=await import('three')
    const {exploration,globeVision}=await import('/globe-vision.js')
    const renderer=new T.WebGLRenderer()
    renderer.setSize(1920,1080)
    const gl=renderer.getContext()
    const debug=gl.getExtension('WEBGL_debug_renderer_info')
    const gpu=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'unknown'
    const camera=new T.PerspectiveCamera(38,1920/1080,.001,20)
    const sphere=new T.Mesh(new T.SphereGeometry(),new T.ShaderMaterial())
    const mask=globeVision(renderer,camera,sphere)
    const body={id:0,radius:12000},remember=exploration()
    let state,cm=[]
    for(let i=0;i<96000;i++){
      const angle=i*2*Math.PI/96000
      cm.push([Math.round(1200000*Math.sin(angle)),0,Math.round(1200000*Math.cos(angle)),1400])
      if(cm.length===4096||i===95999){
        state=remember([],body,{reset:!state,cm})
        cm=[]
      }
    }
    const samples=[]
    camera.position.z=1+80/(body.radius*2*Math.tan(camera.fov*Math.PI/360))
    let maxCaps=0
    const pixel=new Uint8Array(4)
    let target
    const bind=renderer.setRenderTarget.bind(renderer)
    renderer.setRenderTarget=t=>{
      if(t)target=t
      bind(t)
    }
    for(let i=0;i<130;i++){
      sphere.rotation.y=i*.00018
      const now=performance.now()
      mask.sync(state)
      mask.render()
      // Serialise each pass to include GPU completion in the measurement.
      renderer.readRenderTargetPixels(target,480,270,1,1,pixel)
      if(i>=10)samples.push(performance.now()-now)
      maxCaps=Math.max(maxCaps,renderer.info.render.triangles/72)
    }
    const middle=pixel[0]
    renderer.readRenderTargetPixels(target,480,12,1,1,pixel)
    samples.sort((a,b)=>a-b)
    return {gpu,total:state.history.size,maxCaps,medianMs:samples[59],p95Ms:samples[113],middle,edge:pixel[0]}
  })
  console.log(result)
  assert.ok(result.total>70000&&result.maxCaps>0&&result.maxCaps<1000)
  assert.ok(result.middle>0&&result.edge===0)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
