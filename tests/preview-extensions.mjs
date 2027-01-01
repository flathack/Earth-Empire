// Requires the optional local model set, including shipyards and runways.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {assetId} from '../web/building-assets.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const browser=await chromium.launch({args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
await mkdir('build/extensions',{recursive:true})
try{
  for(const epoch of [3,7,10,15]){
    const game=createGame(2,{profile:'AoC',startEpoch:epoch,mapType:'generated',mapSize:8,terrainKind:3,seed:42})
    const types=['archery','stable','siege','wall','gate','tower','alexandria','babel','ishtar','pharos','zeus','dock']
    if(epoch>=9)types.push('navalYard','airfield')
    game.entities=types.map((type,i)=>({id:300+i,owner:0,type,hp:500,maxHp:500,queue:[],
      x:type==='airfield'?0:(i%4-1.5)*13,z:type==='airfield'?30:Math.floor(i/4)*11-14,
      housing:i<3?2:undefined}))
    const state=playerView(game,0,updateVision(game)[0])
    const expected=game.entities.map(e=>assetId(e,epoch,state.aviation))
    assert.ok(expected.every(Boolean))
    const page=await browser.newPage({viewport:{width:1440,height:900}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    page.on('console',msg=>{if(msg.type()==='error'||msg.text().includes('unavailable'))errors.push(msg.text())})
    await page.route('**/scale?*',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <style>body{margin:0}#world{width:100vw;height:100vh}#map{display:none}</style>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto(origin+'/scale?frameProbe=1')
    const actual=await page.evaluate(async state=>{
      const {view}=await import('/view.js'),{Scene}=await import('three')
      const canvas=document.querySelector('#world'),client=await view(canvas,document.querySelector('#map'))
      let scene
      Scene.prototype.onAfterRender=function(r,s,camera){
        if(!r.getRenderTarget()&&camera.isPerspectiveCamera)scene=this
      }
      client.center.set(0,0,3)
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:Math.log(70/client.listener().distance)*1000}))
      const sync=async next=>{
        client.sync(next,[],[])
        await new Promise(done=>canvas.addEventListener('earth-render',done,{once:true}))
      }
      const end=performance.now()+40000
      let nodes
      do{
        await sync(state)
        nodes=state.entities.map(e=>scene.children.find(n=>n.userData.id===e.id))
      }while(performance.now()<end&&nodes.some(n=>!n?.userData.external))
      for(const buildLeft of [100,50,0]){
        const next=structuredClone(state)
        for(const e of next.entities)Object.assign(e,{buildTotal:100,buildLeft})
        await sync(next)
      }
      window.runwayView=async()=>{
        client.center.set(0,0,33)
        canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:Math.log(103/client.listener().distance)*1000}))
        for(let i=0;i<8;i++)await sync(state)
      }
      return nodes.map(n=>{
        let count=0
        n?.getObjectByName('building-asset')?.traverseVisible(m=>{if(m.isMesh&&m.geometry.drawRange.count)count++})
        return count?n.userData.assetId:null
      })
    },state)
    await page.screenshot({path:'build/extensions/epoch-'+epoch+'.jpg',quality:92})
    if(epoch>=9){
      await page.evaluate(()=>window.runwayView())
      await page.screenshot({path:'build/extensions/runway-'+epoch+'.jpg',quality:92})
    }
    await page.close()
    assert.deepEqual(errors,[])
    assert.deepEqual(actual,expected)
    console.log(epoch,actual.length,'models visible')
  }
}finally{await browser.close()}
