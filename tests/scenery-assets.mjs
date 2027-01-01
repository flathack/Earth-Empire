// Compare external trees, resources, animals, ruins, wrecks and scaffolds
// (#366) with the procedural ones in the real renderer. Run
// tools/assets/install-scenery.mjs first and set EARTH_URL. SCENE picks wald,
// fluss, ruinen, wracks or bau. KIND and SEED select the terrain.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081',dir=process.env.OUT||'build/scenery-assets'
await mkdir(dir,{recursive:true})
const scene=process.env.SCENE||'wald',smoke=!!process.env.SMOKE,epoch=+(process.env.EPOCH||7),kind=+(process.env.KIND||3)
const river=scene==='fluss'||scene==='wracks'
const game=createGame(2,river?{profile:'AoC',startEpoch:epoch}:{profile:'AoC',startEpoch:epoch,mapType:'generated',mapSize:+(process.env.MAP_SIZE||8),terrainKind:kind,seed:+(process.env.SEED||42)})
const first=game.entities.find(e=>e.type==='villager'&&e.owner===0),home=game.entities.find(e=>e.owner===0&&e.type!=='villager')??first
const nature=game.entities.filter(e=>e.owner<0)
let id=90000
const add=(type,x,z,extra={})=>{
  const e={...first,type,id:id++,x,z,order:undefined,hp:100,maxHp:100,...extra}
  game.entities.push(e)
  return e
}
const looks=[],lost=[]
game.entities=[...nature]
if(scene==='wald'){
  // Stand at the largest clump of trees near the first start.
  const near=nature.filter(e=>Math.hypot(e.x-home.x,e.z-home.z)<90),trees=near.filter(e=>e.type==='tree')
  const score=t=>trees.filter(e=>Math.hypot(e.x-t.x,e.z-t.z)<9).length
  const clump=trees.reduce((best,t)=>score(t)>score(best)?t:best)
  add('villager',clump.x+2,clump.z+7)
  for(const [i,type] of ['deer','deer','carcass'].entries())add(type,clump.x-5+i*2.6,clump.z+9,{owner:-1,facing:.8+i})
  looks.push(['wald',clump.x,clump.z+4,15],['lichtung',clump.x,clump.z+5,32],['ueberblick',clump.x,clump.z,70],['weit',clump.x,clump.z,140])
  for(const type of ['gold','iron','stone','berries']){
    const spot=near.find(e=>e.type===type)??nature.find(e=>e.type===type)
    if(spot){add('villager',spot.x+2.4,spot.z+2);looks.push([type,spot.x,spot.z,11])}
  }
}else if(scene==='fluss'){
  for(const x of [-30,-15,0,15])add('villager',x,8)
  for(const x of [-14,-8])add('fish',x,0,{owner:-1})
  looks.push(['bruecke',0,0,18],['ufer',-16,0,13],['kahn',-11,2.5,9],['tal',-10,0,48])
}else if(scene==='wracks'){
  const fleet=[...[0,1,2,3,4].map(level=>({level})),...[0,1,2,3,4,5].map(ferryLevel=>({transport:true,ferryLevel,level:ferryLevel})),
    ...Array.from({length:11},(_,level)=>({warRaft:true,frigateLevel:level,level})),...[0,1,2].map(level=>({hunter:true,hunterLevel:level,level}))]
  fleet.forEach((boat,i)=>lost.push(add('boat',-37+Math.floor(i/2)*6,i%2?1.6:-1.6,{...boat,facing:.5})))
  for(let i=0;i<13;i++)add('villager',-37+i*6,9)
  for(let i=0;i<5;i++)looks.push(['fluss'+(i+1),-34+i*16,0,15])
}else{
  const types=[['house',1],['town',2],['barracks',2],['stable',2],['archery',2],['siege',2],['temple',2],['granary',2],['university',2],['hospital',2],['tower'],['gate'],['farm',1],['capital',2],['settlement',2]]
  const cx=home.x,cz=home.z
  game.entities=game.entities.filter(e=>Math.hypot(e.x-cx,e.z-cz)>52)
  types.forEach(([type,housing],i)=>lost.push(add(type,cx-32+i%5*16,cz-16+Math.floor(i/5)*16,{housing,...(scene==='bau'?{buildLeft:60,buildTotal:100}:{})})))
  for(let i=0;i<9;i++)add('villager',cx-24+i%3*24,cz-24+Math.floor(i/3)*20)
  looks.push(['reihe1',cx,cz-16,34],['reihe2',cx,cz,34],['nah',cx-16,cz+2,17],['alle',cx,cz,72])
}
const gone=scene==='ruinen'||scene==='wracks'
const state=playerView(game,0,updateVision(game)[0])
if(gone)assert.equal(state.entities.filter(e=>lost.some(l=>l.id===e.id)).length,lost.length)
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
    await page.goto(origin+'/scale?frameProbe=1'+(mode==='nachher'?'&modelle=1':''))
    await page.evaluate(async ({state,lost,external})=>{
      const {view}=await import('/view.js'),{Scene}=await import('three'),{moraleZones}=await import('/morale.js')
      performance.setResourceTimingBufferSize(5000)
      const canvas=document.querySelector('#world'),client=await view(canvas,document.querySelector('#map'))
      let scene,renderer
      const after=Scene.prototype.onAfterRender
      Scene.prototype.onAfterRender=function(r,s,camera){
        after.call(this,r,s,camera)
        if(!r.getRenderTarget()&&camera.isPerspectiveCamera){scene=this;renderer=r}
      }
      const frame=()=>new Promise(done=>canvas.addEventListener('earth-render',done,{once:true}))
      const sync=next=>client.sync(next,[],moraleZones(next.entities,next.settings.moraleMode))
      const wait=async ms=>{const end=performance.now()+ms;do{await frame()}while(performance.now()<end)}
      const files=()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/modelle/landschaft/')).map(r=>r.name.split('/').at(-1))
      window.look=async(x,z,distance)=>{
        client.center.set(x,0,z)
        canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:Math.log(distance/client.listener().distance)*1000}))
        for(let i=0;i<30;i++)await frame()
        const times=[]
        for(let i=0;i<(innerWidth<1000?2:91);i++){await frame();times.push(performance.now())}
        const sizes=new Map(),names=new Map()
        scene.traverse(m=>{
          if(!m.isMesh)return
          if(m.name)names.set(m.name,(names.get(m.name)??0)+1)
          for(const k of ['map','normalMap','roughnessMap']){
            const t=m.material[k]
            if(t?.isCompressedTexture)sizes.set(t.uuid,t.mipmaps.reduce((n,l)=>n+l.data.byteLength,0))
          }
        })
        return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,materialMiB:Math.round([...sizes.values()].reduce((a,b)=>a+b,0)/2**20),
          fps:+(1000*(times.length-1)/(times.at(-1)-times[0])).toFixed(1),glError:renderer.getContext().getError(),meshes:[...names].slice(0,40)}
      }
      sync(state);await wait(external?9000:3000)
      if(lost.length){
        const next=structuredClone(state)
        next.tick+=1
        next.entities=next.entities.filter(e=>!lost.includes(e.id))
        sync(next)
        await wait(external?9000:2000)
      }
      window.files=files
    },{state,lost:gone?lost.map(e=>e.id):[],external:mode==='nachher'})
    const out=report[mode]={views:{}}
    for(const [name,x,z,distance] of smoke?looks.slice(0,1):looks){
      out.views[name]=await page.evaluate(([x,z,d])=>window.look(x,z,d),[x,z,distance])
      await page.screenshot({path:`${dir}/${name}-${mode}.jpg`,quality:94})
    }
    out.files=await page.evaluate(()=>window.files())
    out.problems=[...new Set(problems)]
    await page.close()
  }
  await writeFile(dir+'/report.json',JSON.stringify(report,null,2))
  for(const [mode,r] of Object.entries(report)){
    console.log(mode,r.files.length+' Dateien',r.problems)
    for(const [name,v] of Object.entries(r.views))console.log(' ',name,v.fps+' FPS',v.calls+' Aufrufe',v.triangles+' Dreiecke',v.materialMiB+' MiB')
  }
  const after=report.nachher
  if(after){
    assert.ok(after.files.includes('pflanzen.glb'),'Keine externen Modelle installiert')
    if(gone)assert.ok(after.files.filter(f=>/^(ruin|wreck)-/.test(f)).length>=Math.min(lost.length,14))
    for(const v of Object.values(after.views))assert.equal(v.glError,0)
    assert.deepEqual(after.problems.filter(p=>!report.vorher?.problems.includes(p)),[])
  }
  if(report.vorher)assert.equal(report.vorher.files.length,0)
}finally{await browser.close()}
