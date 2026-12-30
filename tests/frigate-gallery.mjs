import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {kernel} from '../web/kernel.js'
import {frigates} from '../web/navy.js'

// Isolate hull swaps from the match clock, using the normal scene and visibility.
const ferry=!!process.env.FERRY
const hulls=ferry?Array.from({length:kernel.ferry_count()},(_,i)=>({hp:kernel.ferry_hp(i)})):frigates
const game=createGame(2,{profile:'AoC',startEpoch:13,revealMap:true})
const id=game.nextId++
game.entities.push({type:'boat',id,owner:0,x:-16,z:0,hp:hulls[0].hp,maxHp:hulls[0].hp,
  ...(ferry?{transport:true,passengers:[]}:{warRaft:true,cooldown:0}),facing:1.93})
const state=playerView(game,0,updateVision(game,[],true)[0])
const wreck=!!process.env.WRECK
const dir=process.env.LITE&&!ferry&&!wreck?'build/frigate-lite':ferry?'build/ferry-gallery':wreck?'build/wreck-gallery':'build/frigate-gallery'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/gallery.html?frameProbe=1*',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
    <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
    <style>body{margin:0}#world{display:block;width:100vw;height:100vh}#map{display:none}</style>
    <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
  await page.goto(origin+'/gallery.html?frameProbe=1'+(process.env.LITE?'&lite':''))
  await page.evaluate(async state=>{
    const {Scene}=await import('three')
    const {view}=await import('/view.js')
    const {moraleZones}=await import('/morale.js')
    const canvas=document.querySelector('#world')
    const client=await view(canvas,document.querySelector('#map'))
    const after=Scene.prototype.onAfterRender
    let scene
    Scene.prototype.onAfterRender=function(renderer,s,camera){
      after.call(this,renderer,s,camera)
      if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera)scene=this
    }
    client.playbackTime(state.tick,0)
    client.sync(state,[],moraleZones(state.entities,state.settings.moraleMode))
    const next=()=>new Promise(resolve=>canvas.addEventListener('earth-render',resolve,{once:true}))
    const zoom=async distance=>{
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:1000*Math.log(distance/client.listener().distance)}))
      await next()
      await new Promise(resolve=>setTimeout(resolve,300))
    }
    window.ferryDetail=async({id,distance})=>{
      await zoom(distance)
      const root=scene.children.find(n=>n.userData.id===id)
      return root.getObjectByName('ferry-detail').visible
    }
    window.fps=async()=>{
      let frames=0
      const count=()=>frames++
      canvas.addEventListener('earth-render',count)
      const start=performance.now()
      await new Promise(resolve=>setTimeout(resolve,3000))
      canvas.removeEventListener('earth-render',count)
      return frames*1000/(performance.now()-start)
    }
    window.fleet=async({id,hulls})=>{
      const ship=state.entities.find(e=>e.id===id)
      const boats=Array.from({length:12},(_,i)=>{
        const level=5+i%6,hp=hulls[level].hp
        return {...ship,id:id+i,x:-17+(i%3-1)*5.45,z:(Math.floor(i/3)-1.5)*1.78,
          facing:Math.PI/2,frigateLevel:level,hp,maxHp:hp}
      })
      // A render-only lineup with two copies of each tier. Real matches
      // refit all vessels belonging to one seat at once.
      client.playbackTime()
      state.entities=state.entities.filter(e=>e.id!==id).concat(boats)
      client.center.set(-17,0,0)
      client.sync(state,[],moraleZones(state.entities,state.settings.moraleMode))
      await zoom(16)
      const roots=scene.children.filter(n=>boats.some(b=>b.id===n.userData.id))
      const visible=name=>roots.filter(root=>{
        let found=false
        root.traverseVisible(node=>{if(node.name===name)found=true})
        return found
      }).length
      const result=[]
      for(const distance of [16,26,48]){
        await zoom(distance)
        const times=[]
        const record=()=>times.push(performance.now())
        canvas.addEventListener('earth-render',record)
        await new Promise(resolve=>setTimeout(resolve,3000))
        canvas.removeEventListener('earth-render',record)
        const frames=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b)
        result.push({distance,total:roots.length,gear:visible('deck-fittings'),crew:visible('deck-watch'),
          fps:+(1000*frames.length/(times.at(-1)-times[0])).toFixed(1),p95:frames[Math.floor(.95*frames.length)]})
      }
      await zoom(16)
      return result
    }
    // Send consecutive visible snapshots through the normal replay path.
    // Keep the final heading identical in all poses for pixel comparisons.
    window.watch=async({id,level,hp,pose})=>{
      const ship={...state.entities.find(e=>e.id===id),frigateLevel:level,hp,maxHp:hp,facing:-1.5}
      const target={...ship,owner:1,x:ship.x-6,id:id+1}
      const sync=(tick,facing,firing=false)=>{
        const subject={...ship,facing}
        if(firing)subject.shot={tick,target:target.id}
        const frame={...state,tick,entities:[subject,target]}
        client.playbackTime(tick,0)
        client.sync(frame,[],moraleZones(frame.entities,state.settings.moraleMode))
      }
      const steam=level>=8
      const start=100
      sync(start,pose==='turn'?ship.facing-Math.PI/2:ship.facing)
      sync(start+1,ship.facing,pose==='brace')
      const cycle=steam?4.8:2.6
      const phase=((start+1)*.1+id*.87)%cycle
      const workDelay=((steam?2:.85)-phase+cycle)%cycle*10
      const delay=pose==='turn'?(steam?2:3):pose==='brace'?(steam?1:1.5):workDelay
      const at=start+1+delay
      client.playbackTime(at,0)
      client.center.set(ship.x,0,ship.z)
      await zoom(7)
      const mesh=scene.children.find(n=>n.userData.id===id).getObjectByName('deck-watch').children[0]
      const values=mesh.morphTargetInfluences.slice()
      await next()
      if(!values.every((v,i)=>v===mesh.morphTargetInfluences[i]))throw Error('watch moved during pause')
      return values
    }
    window.hull=async({id,level,hp,wreck,ferry})=>{
      const ship=state.entities.find(e=>e.id===id)
      const key=ferry?'ferryLevel':'frigateLevel'
      Object.assign(ship,{[key]:level,hp,maxHp:hp})
      state.players[0][key]=level
      client.center.set(ship.x,0,ship.z)
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:1000*Math.log(9/client.listener().distance)}))
      client.sync(state,[],moraleZones(state.entities,state.settings.moraleMode))
      await next()
      if(wreck){
        const sunk={...state,tick:state.tick+1,entities:state.entities.filter(e=>e.id!==id)}
        client.playbackTime(sunk.tick,0)
        client.sync(sunk,[],moraleZones(sunk.entities,sunk.settings.moraleMode))
        await next()
        client.playbackTime(sunk.tick+35,0)
        await next()
        await new Promise(resolve=>setTimeout(resolve,300))
        return scene.children.filter(n=>n.userData.wreck===id).map(n=>n.name)
      }
      await new Promise(resolve=>setTimeout(resolve,500))
      return scene.children.filter(n=>n.userData.id===id).map(n=>n.children[0].name)
    }
  },state)
  for(const [level,{hp}] of hulls.entries()){
    const roots=await page.evaluate(args=>window.hull(args),{id,level,hp,wreck,ferry})
    if(ferry)assert.deepEqual(roots,[(wreck?'transport-wreck-':'transport-')+level])
    else assert.deepEqual(roots,wreck?[level?'frigate-wreck-'+level:'war-raft-wreck']:[level?'frigate-'+level:'war-raft'])
    await page.screenshot({path:dir+(ferry&&wreck?'/wreck-':'/hull-')+level+'.jpg',quality:94})
    if(ferry&&!wreck&&level){
      for(const distance of [56,9]){
        const visible=await page.evaluate(args=>window.ferryDetail(args),{id,distance})
        assert.equal(visible,!process.env.LITE&&distance===9)
      }
    }
  }
  if(process.env.WATCH&&!process.env.LITE&&!ferry&&!wreck){
    for(const level of [7,9])for(const [pose,index] of [['work',0],['turn',1],['brace',3]]){
      const weights=await page.evaluate(opts=>window.watch(opts),{id,level,hp:hulls[level].hp,pose})
      console.log(level,pose,weights)
      assert.ok(weights[index]>.99)
      await page.screenshot({path:dir+'/watch-'+level+'-'+pose+'.jpg',quality:94})
    }
  }
  if(process.env.FLEET&&!ferry&&!wreck){
    const rows=await page.evaluate(args=>window.fleet(args),{id,hulls})
    console.log(browser.version(),dir,'1920x1080',JSON.stringify(rows))
    await page.screenshot({path:dir+'/fleet.jpg',quality:94})
    for(const row of rows){
      assert.equal(row.total,12)
      assert.ok(row.fps>0&&row.p95>0)
      if(row.distance===16&&!process.env.LITE)assert.ok(row.crew>0)
      else assert.equal(row.crew,0)
      assert.equal(row.gear,row.distance===48||process.env.LITE?0:12)
    }
  }
  if(ferry&&!wreck){
    const fps=await page.evaluate(()=>window.fps())
    assert.ok(fps>0)
    console.log(browser.version(),dir,'1920x1080','FPS',fps.toFixed(1))
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
