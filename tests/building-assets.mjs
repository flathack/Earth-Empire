// Compare the local building GLB files with the procedural models in the real
// renderer. Run tools/assets/install-buildings.mjs first and set EARTH_URL.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {epochStyle} from '../web/epoch-style.js'
import {assetId,soloIds,styleIds} from '../web/building-assets.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const dir=process.env.OUT||'build/building-assets'
await mkdir(dir,{recursive:true})
// REST=1 shows yards, coastal buildings, the airfield, walls and wonders instead.
const rest=!!process.env.REST
// COMPACT=1 shows the small foundations of matches from before the continental sizes.
const compact=!!process.env.COMPACT
const at=compact?{house:[[-38,2],[-33,2],[-28,2]],farm:[[-22,2]],granary:[[-16,2]],barracks:[[-10,2]],stable:[[-38,11]],siege:[[-32,11]],archery:[[-26,11]],hospital:[[-19,11]],temple:[[-12,11]],university:[[-5,11]],settlement:[[-37,21]],town:[[-27,21]],capital:[[-17,21]],colosseum:[[-5,21]],airfield:[[-22,32]]}:rest?{archery:[[-38,2]],stable:[[-26,2]],siege:[[-14,2]],dock:[[-4,2]],navalYard:[[4,2]],tower:[[-40,15],[-22.2,15]],wall:[-38.1,-36.3,-34.5,-29.1,-27.3,-25.5,-23.9].map(x=>[x,15]),gate:[[-31.8,15]],
  babel:[[-38,28]],ishtar:[[-26,28]],zeus:[[-15,28]],alexandria:[[-4,28]],pharos:[[8,28]],airfield:[[-15,42]]}:{house:[[-38,2],[-28,2],[-18,2]],settlement:[[-4,2]],granary:[[-38,16]],barracks:[[-24,16]],temple:[[-10,16]],hospital:[[-31,31]],university:[[-16,31]],town:[[10,16]],capital:[[0,31]],farm:[[10,0]],colosseum:[[34,20]]}
// EPOCH=7 compares the models for epochs VI to VIII.
const epoch=+(process.env.EPOCH||3),style=epochStyle(epoch),ids=compact?Object.entries(at).flatMap(([type,spots])=>spots.map((_,id)=>assetId({type,id},epoch,{aviation:3}))):rest?[...styleIds(style).filter(id=>/^(archery|stable|siege)/.test(id)),...soloIds(style).filter(id=>!/^(naval|air)/.test(id)),...soloIds(Math.max(2,style)).filter(id=>/^(naval|air)/.test(id))]:styleIds(style).filter(id=>!/^(archery|stable|siege)/.test(id)),otherEpoch=epochStyle(epoch)?3:7
const game=createGame(2,{profile:'AoC',startEpoch:epoch,mapType:'generated',mapSize:8,terrainKind:3,seed:42})
const citizens=game.entities.filter(e=>e.type==='villager'&&e.owner===0).slice(0,4)
// The compact village has buildings where the continental comparison places
// its citizens. Keep sight lines to the test targets free for picking.
const positions=compact?[[-24,16],[-36,16],[-9,16],[-15,16]]:[[-24.9,20.6],[-37.1,20.4],[-9.3,21],[-16,35.4]]
positions.forEach((p,i)=>{[citizens[i].x,citizens[i].z]=p})
game.entities=[...citizens]
let id=300
for(const [type,spots] of Object.entries(at))for(const [x,z] of spots)
  game.entities.push({type,id:id++,x,z,owner:0,hp:450,maxHp:450,queue:[],housing:compact?undefined:type==='house'||type==='farm'?1:type==='colosseum'||rest&&!['archery','stable','siege'].includes(type)?undefined:2,arena:type==='colosseum'&&!compact?2:undefined})
const state=playerView(game,0,updateVision(game)[0])
if(rest||compact)state.aviation=compact?3:4
const built=e=>e.type!=='villager'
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
      const built=e=>e.type!=='villager'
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
          buildings:state.entities.filter(built).map(e=>{
            const node=find(e.id),box=new Box3();let triangles=0
            visible(node,m=>{
              if(m.parent?.name==='ground-support'||m.name==='ground-support'||m.isInstancedMesh)return
              box.expandByObject(m,true);triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3
            })
            // Runway and apron include a buried slab. Check the three actual
            // construction groups independently of the overall bounding box.
            const airfield=e.type==='airfield'&&node.userData.external?node.children.slice(0,3).map(group=>{
              const bounds=new Box3()
              group.traverseVisible(m=>{if(m.isMesh)bounds.expandByObject(m,true)})
              return [bounds.min.y-node.position.y,bounds.max.y-node.position.y]
            }):undefined
            return {airfield,type:e.type,id:e.id,asset:!!node.userData.external,level:node.userData.assetLevel??0,triangles,
              away:+eye.position.distanceTo(node.position).toFixed(1),size:box.getSize(new Vector3()).toArray().map(v=>+v.toFixed(2)),bottom:+(box.min.y-node.position.y).toFixed(3)}
          })}
      }
      window.pickAt=async(id,height)=>{
        const p=find(id).position.clone();p.y+=height;p.project(eye)
        return client.pick((1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2).id
      }
      window.change=async edit=>{
        const next=structuredClone(state)
        for(const e of next.entities)if(built(e))Object.assign(e,edit)
        sync(next)
        for(let i=0;i<3;i++)await frame()
        return next.entities.filter(built).map(e=>{
          const node=find(e.id),box=new Box3(),hall=node.children[0]
          hall.traverse(m=>{if(m.isMesh&&m.visible&&m.geometry.drawRange.count)box.expandByObject(m,true)})
          return {type:e.type,top:+(box.max.y-node.position.y).toFixed(2)}
        })
      }
      const modelled=()=>state.entities.filter(built).map(e=>find(e.id)?.userData.assetId)
      // The models of a style load on first use and replace the others later.
      window.settle=async next=>{
        if(!next)return modelled()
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
    for(const [name,x,z,distance] of (compact?[['dorf',-22,15,44],['nah-hoefe',-32,10,18],['nah-haus',-33,2,14],['nah-halle',-12,3,16],['nah-tempel',-9,11,16],['nah-stadt',-27,21,20],['nah-hauptstadt',-17,21,17],['nah-kolosseum',-5,21,18],['nah-flugplatz',-22,31,18],['fern',-22,15,110]]:rest?[['dorf',-15,17,62],['nah-hoefe',-26,4,30],['nah-mauer',-31,15,22],['nah-hafen',0,3,16],['nah-babel',-38,28,20],['nah-ischtar',-26,28,18],['nah-zeus',-15,28,18],['nah-alexandria',-4,28,18],['nah-pharos',8,28,26],['nah-flugplatz',-15,44,22],['fern',-15,22,110]]:[['dorf',-22,17,62],['strategie',-22,14,38],['nah-tempel',-10,18,17],['nah-haus',-28,3,14],['nah-kaserne',-24,18,17],['nah-stadt',10,15,27],['nah-hauptstadt',0,30,27],['nah-feld',10,0,13],['nah-kolosseum',34,22,38],['arena',34,20,24],['fern',-22,17,110]]).filter(v=>!smoke||['dorf','nah-tempel','nah-hoefe'].includes(v[0]))){
      out.views[name]=await page.evaluate(([x,z,d])=>window.look(x,z,d),[x,z,distance])
      await page.screenshot({path:`${dir}/${name}-${mode}.jpg`,quality:94})
    }
    if(mode==='nachher')out.ids=await page.evaluate(()=>window.settle(null))
    await page.evaluate(()=>window.look(-22,17,62))
    if(!rest)out.picks=await page.evaluate(ids=>Promise.all(ids.map(id=>window.pickAt(id,1.5))),state.entities.filter(built).map(e=>e.id))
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
    if(mode==='nachher'&&!smoke&&!compact&&!(rest&&epochStyle(epoch)>1))out.aged=await page.evaluate(epoch=>window.age(epoch),otherEpoch)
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
  assert.deepEqual([...new Set(after.ids)].sort(),[...ids].sort())
  if(after.aged)assert.deepEqual([...new Set(after.aged)].sort(),ids.map(id=>id.replace(/-s\d/,'-s'+(rest&&/^(naval|air)/.test(id)?Math.max(2,epochStyle(otherEpoch)):epochStyle(otherEpoch)))).sort())
  for(const v of Object.values(after.views)){
    assert.equal(v.glError,0)
    for(const b of v.buildings){
      if(b.airfield){
        const [[base,top],[terminal],[signals]]=b.airfield
        assert.ok(Math.abs(base+.25)<.01&&top>0&&top<.25,JSON.stringify(b))
        assert.ok(Math.abs(terminal)<.06&&Math.abs(signals)<.06,JSON.stringify(b))
      }else assert.ok(b.bottom>(rest?-1.2:-.06)&&b.bottom<.06,JSON.stringify(b))
    }
  }
  if(!rest)assert.deepEqual(after.picks,state.entities.filter(built).map(e=>e.id))
  for(const b of after.start.filter(b=>compact?!['colosseum','airfield'].includes(b.type):!rest||['archery','stable','siege'].includes(b.type)))assert.ok(b.top<=.02,'Dach vor Baubeginn sichtbar: '+JSON.stringify(b))
  assert.deepEqual(after.problems.filter(p=>!report.vorher?.problems.includes(p)),[])
}finally{await browser.close()}
