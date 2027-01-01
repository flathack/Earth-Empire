// Compare the local building GLB files with the procedural models in the real
// renderer. Run tools/assets/install-buildings.mjs first and set EARTH_URL.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {epochStyle} from '../web/epoch-style.js'
import {styleIds} from '../web/building-assets.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const dir=process.env.OUT||'build/building-assets'
await mkdir(dir,{recursive:true})
const at={house:[[-38,2],[-28,2],[-18,2]],settlement:[[-4,2]],granary:[[-38,16]],barracks:[[-24,16]],temple:[[-10,16]],hospital:[[-31,31]],university:[[-16,31]],town:[[10,16]],capital:[[0,31]],farm:[[10,0]],colosseum:[[34,20]]}
// EPOCH=7 compares the models for epochs VI to VIII.
const epoch=+(process.env.EPOCH||3),ids=styleIds(epochStyle(epoch)),otherEpoch=epochStyle(epoch)?3:7
const game=createGame(2,{profile:'AoC',startEpoch:epoch,mapType:'generated',mapSize:8,terrainKind:3,seed:42})
const citizens=game.entities.filter(e=>e.type==='villager'&&e.owner===0).slice(0,4)
;[[-24.9,20.6],[-37.1,20.4],[-9.3,21],[-16,35.4]].forEach((p,i)=>{[citizens[i].x,citizens[i].z]=p})
game.entities=[...citizens]
let id=300
for(const [type,spots] of Object.entries(at))for(const [x,z] of spots)
  game.entities.push({type,id:id++,x,z,owner:0,hp:450,maxHp:450,queue:[],housing:type==='house'||type==='farm'?1:type==='colosseum'?undefined:2,arena:type==='colosseum'?2:undefined})
const state=playerView(game,0,updateVision(game)[0])
const browser=await chromium.launch({args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
// SMOKE=1 checks two views in a small window, for software rendering.
const smoke=!!process.env.SMOKE,report={}
try{
  // ONLY=nachher skips the comparison run while working on the models.
  for(const mode of process.env.ONLY?[process.env.ONLY]:['vorher','nachher']){
    const page=await browser.newPage({viewport:smoke?{width:640,height:360}:{width:1920,height:1080}})
    const problems=[]
    page.on('pageerror',err=>problems.push(err.message))
    page.on('console',message=>{if(['error','warning'].includes(message.type()))problems.push(message.text())})
    await page.route('**/scale?*',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <style>body{margin:0}#world{width:100vw;height:100vh}#map{display:none}</style>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto(origin+'/scale?frameProbe=1'+(mode==='nachher'?'&modelle=1':'&modelle=0'))
    const load=await page.evaluate(async ({state,external})=>{
      const start=performance.now()
      const {view}=await import('/view.js')
      const {Scene,Box3,Vector3}=await import('three')
      const {moraleZones}=await import('/morale.js')
      const canvas=document.querySelector('#world'),client=await view(canvas,document.querySelector('#map'))
      let scene,renderer,eye
      const after=Scene.prototype.onAfterRender
      Scene.prototype.onAfterRender=function(r,s,camera){
        after.call(this,r,s,camera)
        if(!r.getRenderTarget()&&camera.isPerspectiveCamera){scene=this;renderer=r;eye=camera}
      }
      const frame=()=>new Promise(done=>canvas.addEventListener('earth-render',done,{once:true}))
      const sync=next=>client.sync(next,[],moraleZones(next.entities,next.settings.moraleMode))
      const find=id=>scene.children.find(n=>n.userData.id===id)
      const visible=(node,use)=>node.traverse(m=>{if(m.isMesh&&m.visible&&m!==node.children.at(-1))use(m)})
      window.look=async(x,z,distance)=>{
        client.center.set(x,0,z)
        canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:Math.log(distance/client.listener().distance)*1000}))
        for(let i=0;i<5;i++)await frame()
        const times=[]
        for(let i=0;i<(innerWidth<1000?2:61);i++){await frame();times.push(performance.now())}
        const gl=renderer.getContext(),sizes=new Map()
        scene.traverse(m=>{
          if(!m.isMesh)return
          for(const mat of [m.material].flat())for(const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap']){
            const im=mat?.[k]?.image
            if(!im)continue
            const levels=mat[k].mipmaps
            sizes.set(mat[k].source.uuid,mat[k].isCompressedTexture?levels.reduce((n,l)=>n+l.data.byteLength,0):im.width*im.height*16/3)
          }
        })
        return {distance:client.listener().distance,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
          textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries,materialMiB:Math.round([...sizes.values()].reduce((a,b)=>a+b,0)/2**20),
          fps:+(1000*(times.length-1)/(times.at(-1)-times[0])).toFixed(1),glError:gl.getError(),
          buildings:state.entities.filter(e=>e.housing||e.arena).map(e=>{
            const node=find(e.id),box=new Box3();let triangles=0
            visible(node,m=>{
              if(m.parent?.name==='ground-support'||m.name==='ground-support'||m.isInstancedMesh)return
              box.expandByObject(m,true);triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3
            })
            return {type:e.type,id:e.id,asset:!!node.getObjectByName('building-asset'),level:node.userData.assetLevel??0,triangles,
              away:+eye.position.distanceTo(node.position).toFixed(1),size:box.getSize(new Vector3()).toArray().map(v=>+v.toFixed(2)),bottom:+(box.min.y-node.position.y).toFixed(3)}
          })}
      }
      window.pickAt=async(id,height)=>{
        const p=find(id).position.clone();p.y+=height;p.project(eye)
        return client.pick((1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2).id
      }
      window.change=async edit=>{
        const next=structuredClone(state)
        for(const e of next.entities)if(e.housing||e.arena)Object.assign(e,edit)
        sync(next)
        for(let i=0;i<3;i++)await frame()
        return next.entities.filter(e=>e.housing||e.arena).map(e=>{
          const node=find(e.id),box=new Box3(),hall=node.getObjectByName('building-asset')??node.children[0]
          hall.traverse(m=>{if(m.isMesh&&m.visible&&m.geometry.drawRange.count)box.expandByObject(m,true)})
          return {type:e.type,top:+(box.max.y-node.position.y).toFixed(2)}
        })
      }
      const modelled=()=>state.entities.filter(e=>e.housing||e.arena).map(e=>find(e.id)?.userData.assetId)
      // The models of a style load on first use and replace the others later.
      window.settle=async next=>{
        const limit=performance.now()+30000,old=new Set(scene?modelled():[])
        do{sync(next);await frame()}while(external&&performance.now()<limit&&modelled().some(id=>!id||next!==state&&old.has(id)))
        return modelled()
      }
      window.age=epoch=>{
        const next=structuredClone(state)
        next.players[0].epoch=epoch
        return window.settle(next)
      }
      await window.settle(state)
      return Math.round(performance.now()-start)
    },{state,external:mode==='nachher'})
    const out=report[mode]={load,views:{}}
    for(const [name,x,z,distance] of [['dorf',-22,17,62],['strategie',-22,14,38],['nah-tempel',-10,18,17],['nah-haus',-28,3,14],['nah-kaserne',-24,18,17],['nah-stadt',10,15,27],['nah-hauptstadt',0,30,27],['nah-feld',10,0,13],['nah-kolosseum',34,22,38],['arena',34,20,24],['fern',-22,17,110]].filter(v=>!smoke||['dorf','nah-tempel'].includes(v[0]))){
      out.views[name]=await page.evaluate(([x,z,d])=>window.look(x,z,d),[x,z,distance])
      await page.screenshot({path:`${dir}/${name}-${mode}.jpg`,quality:94})
    }
    await page.evaluate(()=>window.look(-22,17,62))
    out.picks=await page.evaluate(ids=>Promise.all(ids.map(id=>window.pickAt(id,1.5))),state.entities.filter(e=>e.housing||e.arena).map(e=>e.id))
    out.start=await page.evaluate(()=>window.change({buildLeft:100,buildTotal:100}))
    out.half=await page.evaluate(()=>window.change({buildLeft:50,buildTotal:100}))
    await page.screenshot({path:`${dir}/bau-${mode}.jpg`,quality:94})
    if(!smoke){
      await page.evaluate(()=>window.look(34,22,38))
      await page.screenshot({path:`${dir}/bau-kolosseum-${mode}.jpg`,quality:94})
      await page.evaluate(()=>window.look(-22,17,62))
    }
    await page.evaluate(()=>window.change({owner:1}))
    await page.screenshot({path:`${dir}/rot-${mode}.jpg`,quality:94})
    if(mode==='nachher'&&!smoke)out.aged=await page.evaluate(epoch=>window.age(epoch),otherEpoch)
    out.problems=[...new Set(problems)]
    await page.close()
  }
  await writeFile(dir+'/report.json',JSON.stringify(report,null,2))
  for(const [mode,r] of Object.entries(report)){
    console.log(mode,'Laden',r.load,'ms',r.problems)
    for(const [name,v] of Object.entries(r.views))console.log(' ',name,v.fps+' FPS',v.calls+' Aufrufe',v.triangles+' Dreiecke',v.textures+' Texturen',v.materialMiB+' MiB','Stufen '+v.buildings.map(b=>b.level).join(''))
    console.log('  Bauanfang',r.start.map(b=>b.type+' '+b.top).join(', '))
  }
  const after=report.nachher
  assert.ok(after,'Nachher-Lauf fehlt')
  assert.ok(after.views.dorf.buildings.every(b=>b.asset),'Modell fehlt')
  assert.equal(after.views.dorf.buildings.length,ids.length)
  if(after.aged)assert.deepEqual([...new Set(after.aged)].sort(),styleIds(epochStyle(otherEpoch)).sort())
  for(const v of Object.values(after.views)){
    assert.equal(v.glError,0)
    for(const b of v.buildings)assert.ok(Math.abs(b.bottom)<.06,JSON.stringify(b))
  }
  assert.deepEqual(after.picks,state.entities.filter(e=>e.housing||e.arena).map(e=>e.id))
  for(const b of after.start)assert.ok(b.top<=.02,'Dach vor Baubeginn sichtbar: '+JSON.stringify(b))
  assert.deepEqual(after.problems.filter(p=>!report.vorher?.problems.includes(p)),[])
}finally{await browser.close()}
