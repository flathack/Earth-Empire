import assert from 'node:assert/strict'
import {launch} from '../tools/bench/launch.js'

// The living sea beside a coast: GPU=1 checks chart, plants and animals.
// The software renderer compiles the same shader but leaves all of it out.
const hardware=!!process.env.GPU
const browser=await launch(hardware?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:960,height:600}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(/shader|webglprogram/i.test(m.text())&&m.type()==='error')errors.push(m.text().slice(0,500))})
  await page.goto(base+'/planet.html?seed=42&radius=2048&startEpoch=1#solo')
  await page.waitForSelector('#controls:not([hidden])',{timeout:60000})
  await page.evaluate(async()=>{
    const {Scene,Vector3}=await import('three'),{kernel}=await import('/kernel.js')
    const after=Scene.prototype.onAfterRender
    await new Promise(done=>{
      Scene.prototype.onAfterRender=function(renderer,scene,camera){
        after.call(this,renderer,scene,camera)
        if(renderer.getRenderTarget()||!scene.children.some(o=>o.geometry?.type==='SphereGeometry'))return
        window.scene=scene
        window.camera=camera
        done()
      }
    })
    const ball=window.ball=scene.children.find(o=>o.geometry?.type==='SphereGeometry')
    const radius=2048,y=.3,r=Math.sqrt(1-y*y),point=a=>new Vector3(r*Math.cos(a),y,r*Math.sin(a))
    const height=a=>kernel.globe_height(0,radius,42,...point(a).toArray())
    let a=0
    while(!(height(a)<0&&height(a+2/radius)>=0))a+=2/radius
    ball.quaternion.setFromUnitVectors(point(a),new Vector3(0,0,1))
  })
  await page.mouse.move(480,300)
  // Zoom down to the beach.
  await page.evaluate(()=>{
    // The uniform holds the radius in metres, the camera works in radii.
    window.view=()=>(camera.position.z-1)*ball.material.uniforms.metres.value*2*Math.tan(camera.fov*Math.PI/360)
    document.querySelector('#world').dispatchEvent(new WheelEvent('wheel',{deltaY:1000*Math.log(70/view())}))
  })
  const look=()=>page.evaluate(()=>{
    const u=ball.material.uniforms,counts={}
    scene.traverse(o=>{if(o.isInstancedMesh&&o.visible)counts[o.name]=(counts[o.name]??0)+o.count})
    return {span:u.coastSpan.value,wind:u.wind.value,metres:view(),counts}
  })
  if(hardware){
    await page.waitForFunction(()=>ball.material.uniforms.coastSpan.value>0,null,{timeout:20000})
    await page.waitForTimeout(2500)
  }else await page.waitForTimeout(6000)
  const now=await look()
  console.log(JSON.stringify(now))
  assert(now.metres<120)
  assert(now.wind>=0&&now.wind<=1.2)
  const sea=['shoals','driftwood','starfish','surf-stones','kelp','shore-reeds','gulls']
  const total=sea.reduce((n,name)=>n+(now.counts[name]??0),0)
  if(hardware)assert(total>20,'the shore is empty')
  else{assert.equal(now.span,0);assert.equal(total,0)}
  assert.deepEqual(errors,[])
}finally{await browser.close()}
