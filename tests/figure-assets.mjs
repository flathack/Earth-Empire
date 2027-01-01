// Compare external people (#366) with the procedural ones in the real renderer.
// Run tools/assets/install-figures.mjs first and set EARTH_URL. EPOCH picks the
// style, UNITS a comma separated list of unit ids.
import {chromium} from 'playwright'
import {actorIndex} from './helpers/actor-index.js'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {epochStyle} from '../web/epoch-style.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081',dir=process.env.OUT||'build/figure-assets'
await mkdir(dir,{recursive:true})
const epoch=+(process.env.EPOCH||3),style=epochStyle(epoch),smoke=!!process.env.SMOKE
const installed=Object.keys(await actorIndex(origin,'figuren'))
const defaults={3:'clubman,spearman,maceman,phalanx,shortsword,bowman,slinger,horseman,gilgamesh,sargon',7:'longsword,pikeman,halberdier,viking,longbow,crossbow,knight,cataphract,lionheart,isabella',
  10:'musketeer,grenadier,doughboy,machine-gun,sniper,sharpshooter,dragoon,carabineer,napoleon,brandt',13:'marine,bazooka,stinger,sentinel,guardian,watchman,flamethrower,okafor,arai,nasir'}
const units=(process.env.UNITS||defaults[epoch]).split(',')
const heritage=+(process.env.HERITAGE||0)
const game=createGame(2,{profile:'AoC',startEpoch:epoch,mapType:'generated',mapSize:8,terrainKind:3,seed:42})
const first=game.entities.find(e=>e.type==='villager'&&e.owner===0)
game.entities=[]
let id=300
const add=(type,x,z,extra={})=>game.entities.push({...first,type,id:id++,x,z,order:undefined,...extra})
// Front row: every unit once. Second row: citizens. Behind them a battalion.
units.forEach((unit,i)=>add('soldier',-22+(i-(units.length-1)/2)*2.4,17,{unit,hp:100,maxHp:100}))
for(let i=0;i<12;i++)add('villager',-22+(i-5.5)*1.6,12.5)
if(!smoke)for(let i=0;i<120;i++)add('soldier',-22+(i%20-9.5)*1.5,1-Math.floor(i/20)*1.5,{unit:units[Math.floor(i/20)%units.length],hp:100,maxHp:100})
const state=playerView(game,0,updateVision(game)[0])
if(heritage)state.players[0].heritage=heritage
const browser=await chromium.launch({args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const report={}
try{
  for(const mode of process.env.ONLY?[process.env.ONLY]:['vorher','nachher']){
    const page=await browser.newPage({viewport:smoke?{width:640,height:360}:{width:1920,height:1080}}),problems=[]
    page.on('pageerror',err=>problems.push(err.message))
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
      const figures=()=>state.entities.map(e=>{
        const node=scene.children.find(n=>n.userData.id===e.id),root=node?.userData.rider??node
        const skin=root?.children.find(c=>c.isSkinnedMesh)
        return {id:e.id,unit:e.unit??e.type,external:skin?.material.name==='figur',
          triangles:(skin?.geometry.index?.count??skin?.geometry.attributes.position.count??0)/3,parts:root?.children.filter(c=>c.isSkinnedMesh).length}
      })
      window.look=async(x,z,distance)=>{
        client.center.set(x,0,z)
        canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:Math.log(distance/client.listener().distance)*1000}))
        for(let i=0;i<8;i++)await frame()
        const times=[]
        for(let i=0;i<(innerWidth<1000?2:61);i++){await frame();times.push(performance.now())}
        const sizes=new Map()
        scene.traverse(m=>{
          if(m.isMesh&&m.material.name==='figur')for(const k of ['map','normalMap','roughnessMap']){
            const t=m.material[k]
            sizes.set(t.source.uuid,t.mipmaps.reduce((n,l)=>n+l.data.byteLength,0))
          }
        })
        return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,materialMiB:Math.round([...sizes.values()].reduce((a,b)=>a+b,0)/2**20),
          fps:+(1000*(times.length-1)/(times.at(-1)-times[0])).toFixed(1),glError:renderer.getContext().getError(),figures:figures()}
      }
      window.order=async(make)=>{
        const next=structuredClone(state)
        for(const e of next.entities)Object.assign(e,make==='work'?e.type==='villager'?{order:{type:'gather',target:1},resource:['wood','stone','gold'][e.id%3]}:{}:
          e.type==='soldier'?{order:{type:'attack',target:next.entities[0].id}}:{})
        sync(next)
        for(let i=0;i<20;i++)await frame()
      }
      const limit=performance.now()+(external?30000:4000)
      do{sync(state);await frame()}while(performance.now()<limit&&(!scene||external&&figures().some(f=>!f.external)))
      return figures().filter(f=>!f.external).map(f=>f.unit)
    },{state,external:mode==='nachher'})
    const out=report[mode]={settled,views:{}}
    for(const [name,x,z,distance] of [['reihe',-22,15,18],['nah-links',-29,16.5,7.5],['nah-mitte',-22,16.5,7.5],['nah-rechts',-15,16.5,7.5],['buerger',-22,12.5,9],['strategie',-22,9,38],['fern',-22,5,70]].filter(v=>!smoke||v[0]==='reihe')){
      out.views[name]=await page.evaluate(([x,z,d])=>window.look(x,z,d),[x,z,distance])
      await page.screenshot({path:`${dir}/${name}-${mode}.jpg`,quality:94})
    }
    for(const action of ['attack','work']){
      await page.evaluate(a=>window.order(a),action)
      out.views[action]=await page.evaluate(([x,z,d])=>window.look(x,z,d),action==='work'?[-22,12.5,9]:[-22,15,18])
      await page.screenshot({path:`${dir}/${action}-${mode}.jpg`,quality:94})
    }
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
    const wanted=[...units,...installed.some(n=>n.startsWith('villager-s'+style))?['villager']:[]]
    assert.deepEqual(after.settled.filter(u=>wanted.includes(u)),[],'Ohne externes Modell')
    for(const v of Object.values(after.views))assert.equal(v.glError,0)
    assert.deepEqual(after.problems.filter(p=>!report.vorher?.problems.includes(p)),[])
  }
}finally{await browser.close()}
