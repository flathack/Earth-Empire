import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createGame,step} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

function frames(profile){
  const game=createGame(2,{profile,startEpoch:4,stock:'river'})
  let fog=updateVision(game)
  const own=game.entities.find(e=>e.owner===0&&e.type==='soldier')
  const units=['chariot-archer','cavalry-archer','elephant-archer']
  const ids=[]
  for(const [i,unit] of units.entries()){
    const e=i===0?own:structuredClone(own)
    if(i>0){e.id=game.nextId++;game.entities.push(e)}
    Object.assign(e,{unit,x:-7+i*1.8,z:13,order:null})
    ids.push(e.id)
  }
  const snap=()=>structuredClone(playerView(game,0,fog[0]))
  const out=[snap()]
  for(const e of game.entities.filter(e=>ids.includes(e.id)))e.x+=.7
  step(game);fog=updateVision(game,fog);out.push(snap())
  return {out,ids}
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    const page=await browser.newPage({viewport:{width:800,height:500}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.route('**/mount-voyage',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/mount-voyage')
    const result=await page.evaluate(async({out,ids})=>{
      const {Scene}=await import('three')
      const {view}=await import('/view.js')
      const {moraleZones}=await import('/morale.js')
      const client=await view(document.querySelector('#world'),document.querySelector('#map'))
      const original=Scene.prototype.onAfterRender
      let scene,eye
      Scene.prototype.onAfterRender=function(renderer,s,camera){
        original.call(this,renderer,s,camera)
        if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera){scene=this;eye=camera}
      }
      const sync=(state,selected)=>client.sync(state,selected,moraleZones(state.entities,state.settings.moraleMode))
      const wait=async()=>{
        if(!scene)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        await new Promise(requestAnimationFrame)
      }
      sync(out[0],[ids[0]]);await wait()
      const nodes=()=>scene.children.filter(n=>ids.includes(n.userData.id))
      if(nodes().length!==3)throw Error('missing mounted nodes '+nodes().length)
      for(const node of nodes()){
        if(!node.userData.rider||!node.userData.mount)throw Error('mounted model missing')
        if(Math.abs(node.children.at(-1).scale.x-node.userData.mountRadius)>1e-6)throw Error('selection radius mismatch')
      }
      const selected=nodes().find(n=>n.userData.id===ids[0])
      if(!selected.children.at(-1).visible)throw Error('selection lost')
      for(const node of nodes())for(const leg of node.userData.mount.userData.legs)leg.group.rotation.x=0
      sync(out[1],[]);await wait();await wait()
      const moved=nodes().some(n=>n.userData.mount.userData.legs.some(leg=>Math.abs(leg.group.rotation.x)>.01))
      if(!moved)throw Error('mount legs did not move')
      const group=structuredClone(out[1])
      const elephant=group.entities.find(e=>e.id===ids[2])
      for(let i=0;i<5;i++)group.entities.push({...elephant,id:10000+i,x:-16+i*3,z:8})
      sync(group,[ids[2]])
      await wait();await wait()
      const originalElephant=nodes().find(n=>n.userData.id===ids[2])
      const shapes=new Set()
      originalElephant.userData.mount.traverseVisible(p=>{if(p.isMesh)shapes.add(p.geometry)})
      const batches=()=>scene.children.filter(p=>p.isInstancedMesh&&shapes.has(p.geometry))
      if(!batches().some(p=>p.count===6))throw Error('missing elephant instances')
      const aim=originalElephant.position.clone()
      aim.y+=1.55
      aim.project(eye)
      const picked=client.pick((aim.x+1)*innerWidth/2,(1-aim.y)*innerHeight/2)
      if(picked.id!==ids[2])throw Error('individual selection lost '+JSON.stringify(picked))
      const remaining=structuredClone(out[1])
      remaining.entities=remaining.entities.filter(e=>e.id!==ids[1])
      sync(remaining,[]);await wait()
      if(nodes().length!==2||batches().length)throw Error('removal lost')
      return {count:nodes().length}
    },frames(profile))
    assert.equal(result.count,2)
    assert.deepEqual(errors,[])
    console.log(profile,'verified three mounted types, animated legs, individual picking in a group and batch removal')
    await page.close()
  }
}finally{await browser.close()}
