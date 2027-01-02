// Compare external siege engines, mounts, ships and fighters (#366) with the
// procedural ones in the real renderer. Run tools/assets/install-units.mjs
// first and set EARTH_URL. SCENE picks land, wasser or luft.
import {chromium} from 'playwright'
import {actorIndex} from './helpers/actor-index.js'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081',dir=process.env.OUT||'build/unit-assets'
await mkdir(dir,{recursive:true})
const scene=process.env.SCENE||'land',smoke=!!process.env.SMOKE,epoch=+(process.env.EPOCH||(scene==='luft'?10:7))
const installed=await actorIndex(origin,'einheiten')
const game=createGame(2,scene==='wasser'?{profile:'AoC',startEpoch:epoch}:{profile:'AoC',startEpoch:epoch,mapType:'generated',mapSize:8,terrainKind:3,seed:42})
const first=game.entities.find(e=>e.type==='villager'&&e.owner===0)
game.entities=[]
let id=300
const add=(type,x,z,extra={})=>game.entities.push({...first,type,id:id++,x,z,order:undefined,hp:100,maxHp:100,...extra})
const rows=[['ram','heavy-ram','catapult','trebuchet','stone-thrower','ballista','siege-tower','heavy-siege-tower'],
  ['basilisk','serpentine','culverin','bronze-cannon','bombard','artillery','howitzer'],['at-57','at-120','paladin','colossus','thor','hercules'],
  ['horseman','spear-cavalry','cavalry-archer','persian-cavalry','cataphract','knight'],['dragoon','carabineer','royal-cuirassier','imperial-cuirassier','chariot-archer','war-elephant','elephant-archer']]
const looks=[]
if(scene==='land'){
  rows.forEach((row,r)=>{
    row.forEach((unit,i)=>add('soldier',-22+(i-(row.length-1)/2)*3.7,20-r*7,{unit}))
    looks.push(['reihe'+(r+1),-22,20-r*7,r?15:19])
  })
  looks.push(['alle',-22,7,42],['fern',-22,7,75])
}else if(scene==='wasser'){
  const fleet=[...[0,1,2,3,4].map(level=>({level})),...[0,1,2,3,4,5].map(ferryLevel=>({transport:true,ferryLevel})),
    ...Array.from({length:11},(_,frigateLevel)=>({warRaft:true,frigateLevel})),...[0,1,2].map(hunterLevel=>({hunter:true,hunterLevel,level:0}))]
  fleet.forEach((boat,i)=>add('boat',-37+Math.floor(i/2)*6,i%2?1.6:-1.6,{...boat,facing:.5}))
  for(let i=0;i<5;i++)looks.push(['fluss'+(i+1),-34+i*16,0,15])
}else{
  // Spotters on the ground light the fog below the aircraft.
  for(const x of [-34,-22,-10])add('villager',x,16)
  looks.push(['reihe',-22,1,27],['weit',-22,4,45])
}
const state=playerView(game,0,updateVision(game)[0])
if(scene==='luft')state.aircraft=[0,1,2,3,4,5].map(level=>({id:level+1,owner:level%2,level,x:-22+(level-2.5)*4,z:10,hp:level===3?10:999,facing:.35}))
const browser=await chromium.launch({args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const report={}
try{
  for(const mode of process.env.ONLY?[process.env.ONLY]:['vorher','nachher']){
    const page=await browser.newPage({viewport:smoke?{width:640,height:360}:{width:1920,height:1080}}),problems=[]
    page.on('pageerror',err=>{problems.push(err.stack);console.error(err.stack)})
    page.on('console',message=>{if(['error','warning'].includes(message.type()))problems.push(message.text())})
    await page.route('**/scale?*',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <style>body{margin:0}#world{width:100vw;height:100vh}#map{display:none}</style>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto(origin+'/scale?frameProbe=1'+(mode==='nachher'?'&modelle=1':'&modelle=0'))
    const settled=await page.evaluate(async ({state,external})=>{
      const {view}=await import('/view.js'),{Scene}=await import('three'),{moraleZones}=await import('/morale.js')
      const canvas=document.querySelector('#world'),client=await view(canvas,document.querySelector('#map'))
      let scene,renderer
      const after=Scene.prototype.onAfterRender
      Scene.prototype.onAfterRender=function(r,s,camera){
        after.call(this,r,s,camera)
        if(!r.getRenderTarget()&&camera.isPerspectiveCamera){scene=this;renderer=r}
      }
      const frame=()=>new Promise(done=>canvas.addEventListener('earth-render',done,{once:true}))
      const sync=next=>client.sync(next,[],moraleZones(next.entities,next.settings.moraleMode))
      const units=()=>[...state.entities.filter(e=>e.type!=='villager').map(e=>[e.unit??JSON.stringify(e),scene.children.find(n=>n.userData.id===e.id)]),
        ...(state.aircraft??[]).map((e,i)=>['fighter-'+e.level,scene.getObjectByName('aircraft')?.children[i]?.children[0]])]
        .map(([name,node])=>({name,asset:node?.userData.unitAsset??null}))
      window.look=async(x,z,distance)=>{
        client.center.set(x,0,z)
        canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:Math.log(distance/client.listener().distance)*1000}))
        for(let i=0;i<8;i++)await frame()
        const times=[]
        for(let i=0;i<(innerWidth<1000?2:61);i++){await frame();times.push(performance.now())}
        const sizes=new Map()
        scene.traverse(m=>{
          if(m.isMesh&&/^einheit/.test(m.material.name))for(const k of ['map','normalMap','roughnessMap']){
            const t=m.material[k]
            if(t)sizes.set(t.uuid,t.mipmaps.reduce((n,l)=>n+l.data.byteLength,0))
          }
        })
        return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,materialMiB:Math.round([...sizes.values()].reduce((a,b)=>a+b,0)/2**20),
          fps:+(1000*(times.length-1)/(times.at(-1)-times[0])).toFixed(1),glError:renderer.getContext().getError(),units:units()}
      }
      window.order=async()=>{
        const next=structuredClone(state)
        // March towards the camera, so wheels, legs and oars move.
        for(let step=0;step<8;step++){
          next.tick++
          for(const e of next.entities){e.z+=e.type==='boat'?0:.18;e.x+=e.type==='boat'?.15:0;e.order={type:'move',x:e.x,z:e.z+9}}
          sync(next)
          for(let i=0;i<6;i++)await frame()
        }
      }
      const limit=performance.now()+(external?40000:4000)
      do{sync(state);await frame()}while(performance.now()<limit&&(!scene||external&&units().some(f=>!f.asset)))
      return units().filter(f=>!f.asset).map(f=>f.name)
    },{state,external:mode==='nachher'})
    const out=report[mode]={settled,views:{}}
    for(const [name,x,z,distance] of smoke?looks.slice(0,1):looks){
      out.views[name]=await page.evaluate(([x,z,d])=>window.look(x,z,d),[x,z,distance])
      await page.screenshot({path:`${dir}/${name}-${mode}.jpg`,quality:94})
    }
    await page.evaluate(()=>window.order())
    await page.screenshot({path:`${dir}/marsch-${mode}.jpg`,quality:94})
    out.problems=[...new Set(problems)]
    await page.close()
  }
  await writeFile(dir+'/report.json',JSON.stringify(report,null,2))
  for(const [mode,r] of Object.entries(report)){
    console.log(mode,'prozedural',r.settled.length,r.problems)
    for(const [name,v] of Object.entries(r.views))console.log(' ',name,v.fps+' FPS',v.calls+' Aufrufe',v.triangles+' Dreiecke',v.materialMiB+' MiB')
  }
  const after=report.nachher
  if(after){
    assert.ok(Object.keys(installed).length)
    assert.deepEqual(after.settled,[],'Ohne externes Modell')
    for(const v of Object.values(after.views))assert.equal(v.glError,0)
    assert.deepEqual(after.problems.filter(p=>!report.vorher?.problems.includes(p)),[])
  }
}finally{await browser.close()}
