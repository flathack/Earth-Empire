import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

// Fixed comparison stand using the real renderer and a filtered game snapshot.
const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const field=!!process.env.SCALE_FIELD,fort=!!process.env.SCALE_FORT
const yard=Number(process.env.SCALE_YARD||0)
const care=Number(process.env.SCALE_CARE||0)
const academy=Number(process.env.SCALE_ACADEMY||0)
const grain=Number(process.env.SCALE_GRAIN||0)
const scenes={
  grain:{
    epoch:grain,center:13.12,distances:[33,16],suffix:'-grain-'+grain,
    positions:[[-20.54,13.74],[-19.36,13.71],[-16,12],[-16.1,13.81]],
    buildings:[[300,'granary',-20,12],[301,'farm',-16,12]]
  },
  academy:{
    epoch:academy,center:13.05,distances:[33,19],suffix:'-academy-'+academy,
    positions:[[-18.64,14.04],[-17.42,14.06],[-20.16,12.7],[-15.98,12.62]],
    buildings:[[300,'university',-18,12]]
  },
  care:{
    epoch:care,center:13.45,distances:[33,18],suffix:'-care-'+care,
    positions:[[-20.65,13.55],[-19.35,13.4],[-16.35,14.04],[-14.8,13.67]],
    buildings:[[300,'hospital',-20.25,12],[301,'temple',-15.75,12]]
  },
  yard:{
    epoch:yard,center:12.9,distances:[34,16],suffix:'-yard-'+yard,
    positions:[[-21.45,13.55],[-18.5,13.9],[-16,13.95],[-14.3,13.52]],
    buildings:[[300,'stable',-20,12],[301,'siege',-16,12]]
  },
  fort:{
    epoch:6,center:9.8,distances:[24,17],suffix:'-fort',
    positions:[[-19.48,13.07],[-16.57,13.19],[-21,13.05],[-14.6,13]],
    buildings:[[300,'gate',-18,12],[301,'wall',-20.5,12],[302,'wall',-15.5,12],
      [303,'tower',-22.6,12],[304,'wall',-13.6,12]]
  },
  field:{
    epoch:12,center:12.8,distances:[21,8],suffix:'-field',
    positions:[[-18.68,12.64],[-16.52,12.14],[-20.8,12.2],[-15,12.4]],
    buildings:[[300,'airfield',-18,12]]
  },
  village:{
    epoch:3,center:12.8,distances:[21,8],suffix:'',
    positions:[[-18.32,13.55],[-17.13,13.38],[-20.8,12],[-13.65,14.4]],
    buildings:[[300,'house',-18,12],[301,'barracks',-23,12],[302,'archery',-14,12]]
  }
}
assert.ok([field,fort,yard,care,academy,grain].filter(Boolean).length<=1)
const {epoch,center,distances,suffix,positions,buildings}=grain?scenes.grain:academy?scenes.academy:care?scenes.care:yard?scenes.yard:fort?scenes.fort:field?scenes.field:scenes.village
const dir='build/scale-'+new URL(origin).port+suffix
await mkdir(dir,{recursive:true})
const game=createGame(2,{profile:'AoC',startEpoch:epoch})
const citizens=game.entities.filter(e=>e.type==='villager'&&e.owner===0).slice(0,4)
for(const [i,e] of citizens.entries())[e.x,e.z]=positions[i]
game.entities=[...citizens]
if(fort)game.entities.push({type:'soldier',unit:'cavalry-archer',id:305,x:-18,z:12,owner:0,hp:100,maxHp:100})
for(const [id,type,x,z] of buildings)
  game.entities.push({type,id,x,z,owner:0,hp:450,maxHp:450,queue:[]})
const state=playerView(game,0,updateVision(game)[0])
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.route('**/scale?*',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
    <style>body{margin:0}#world{width:100vw;height:100vh}#map{display:none}</style>
    <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
    <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
  await page.goto(origin+'/scale?frameProbe=1')
  await page.evaluate(async({state,center})=>{
    const {view}=await import('/view.js')
    const {Scene,Box3}=await import('three')
    const {moraleZones}=await import('/morale.js')
    const canvas=document.querySelector('#world')
    const client=await view(canvas,document.querySelector('#map'))
    let scene
    const render=Scene.prototype.onAfterRender
    Scene.prototype.onAfterRender=function(renderer,s,camera){
      render.call(this,renderer,s,camera)
      if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera)scene=this
    }
    client.sync(state,[],moraleZones(state.entities,state.settings.moraleMode))
    client.center.set(-18,0,center)
    window.inspectScale=async distance=>{
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:Math.log(distance/client.listener().distance)*1000}))
      const frames=[]
      await new Promise(resolve=>{
        function next(){
          frames.push(performance.now())
          if(frames.length===61){canvas.removeEventListener('earth-render',next);resolve()}
        }
        canvas.addEventListener('earth-render',next)
      })
      const heights=scene.children.filter(n=>n.userData.type==='villager').map(node=>{
        const bounds=new Box3().setFromObject(node,true)
        return +(bounds.max.y-node.position.y).toFixed(3)
      })
      return {distance:client.listener().distance,heights,fps:Math.round(60000/(frames.at(-1)-frames[0]))}
    }
  },{state,center})
  for(const distance of distances){
    const result=await page.evaluate(d=>window.inspectScale(d),distance)
    console.log(result)
    await page.screenshot({path:dir+'/'+distance+'.jpg',quality:94})
    assert.equal(result.heights.length,4)
    if(!process.env.SCALE_BASELINE)for(const h of result.heights)assert.ok(h>1.5&&h<2.1)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
