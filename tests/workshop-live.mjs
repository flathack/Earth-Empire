import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const out='build/halls'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const [epoch,style] of [[7,2],[9,3],[12,4],[15,5]]){
    const profile=epoch===15?'AoC':'EE'
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    const errors=[]
    await page.addInitScript(installPilot)
    await page.addInitScript(()=>localStorage.setItem('language','de'))
    page.on('pageerror',err=>errors.push(err.message))
    let site
    page.on('websocket',s=>s.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type==='state')site=packet.game.entities.find(e=>e.type==='siege')
    }))
    async function wait(fn){
      const end=Date.now()+24000
      while(!fn()){
        assert.deepEqual(errors,[])
        if(Date.now()>end)throw Error('Timeout '+fn)
        await page.waitForTimeout(50)
      }
    }
    const shot=label=>page.screenshot({path:out+'/'+epoch+'-'+label+'.jpg',quality:94})
    await page.goto(origin+'/?stock=deathmatch&frameProbe=1&room=hall-'+Date.now()+'&profile='+profile+'&startEpoch='+epoch)
    await page.waitForFunction(()=>window.pilotReady)
    await page.evaluate(async()=>{
      const {Scene}=await import('three')
      const original=Scene.prototype.onAfterRender
      window.phases=new Set()
      Scene.prototype.onAfterRender=function(renderer,scene,camera){
        original?.call(this,renderer,scene,camera)
        if(renderer.getRenderTarget()||!camera.isPerspectiveCamera)return
        const n=scene.children.find(m=>m.userData.type==='siege')
        if(!n)return
        const parts=n.children.filter(m=>m.visible&&m.userData.phase!==undefined)
        for(const m of parts)if(m.scale.y>0&&m.scale.y<1)window.phases.add(m.userData.phase)
        window.hall={far:n.userData.workshopFar,style:n.userData.workshopStyle,
          triangles:parts.reduce((sum,m)=>sum+m.geometry.attributes.position.count/3,0),
          shadows:renderer.shadowMap.enabled&&parts.every(m=>m.receiveShadow&&m.castShadow)}
      }
    })
    await page.evaluate(()=>window.play([{type:'build',ids:[3,4,5,6],kind:'siege',x:-19.79166,z:7.61284}]))
    await wait(()=>site)
    assert.equal(site.x,-19.79166)
    assert.equal(site.z,7.61284)
    const map=await page.locator('#map').boundingBox()
    await page.mouse.click(map.x+map.width*(.5+site.x/100),map.y+map.height*(.5+site.z/100))
    await page.mouse.move(960,540)
    await page.mouse.wheel(0,-1140)
    await wait(()=>site.buildLeft<63)
    await shot('build')
    await wait(()=>site.buildLeft===0)
    await page.waitForFunction(()=>window.hall?.far===false&&window.hall.triangles>3000)
    await page.waitForTimeout(400)
    const near=await page.evaluate(()=>window.hall)
    assert.equal(near.style,style)
    assert.ok(near.shadows)
    await shot('close')
    const fps=await page.evaluate(async()=>{
      let frames=0
      const draw=()=>frames++
      const canvas=document.querySelector('#world'),start=performance.now()
      canvas.addEventListener('earth-render',draw)
      await new Promise(resolve=>setTimeout(resolve,3000))
      canvas.removeEventListener('earth-render',draw)
      return frames*1000/(performance.now()-start)
    })
    await page.mouse.wheel(0,1140)
    await page.waitForFunction(()=>window.hall?.far)
    const far=await page.evaluate(()=>window.hall)
    assert.ok(far.shadows&&far.triangles<near.triangles*.5)
    await shot('far')
    const phases=await page.evaluate(()=>[...window.phases])
    assert.deepEqual(phases,[0,1,2])
    assert.deepEqual(errors,[])
    console.log(profile,epoch,near.triangles,far.triangles,fps.toFixed(1),browser.version())
    await page.close()
  }
}finally{await browser.close()}
