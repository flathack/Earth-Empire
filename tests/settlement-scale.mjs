import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

// Fixed comparison stand using the real renderer and a filtered game snapshot.
const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const range=Number(process.env.SCALE_RANGE||0)
const field=!!process.env.SCALE_FIELD,fort=!!process.env.SCALE_FORT
const fighter=Number(process.env.SCALE_FIGHTER||0)
const yard=Number(process.env.SCALE_YARD||0)
const care=Number(process.env.SCALE_CARE||0)
const academy=Number(process.env.SCALE_ACADEMY||0)
const ring=!!process.env.SCALE_RING
const plot=Number(process.env.SCALE_PLOT||0)
const grain=Number(process.env.SCALE_GRAIN||0)
const stag=!!process.env.SCALE_STAG
const marine=Number(process.env.SCALE_MARINE||0)
const dock=Number(process.env.SCALE_DOCK||0)
const motors=!!process.env.SCALE_MOTORS
const zeus=Number(process.env.SCALE_ZEUS||0)
const alexandria=Number(process.env.SCALE_ALEXANDRIA||0)
const pharos=Number(process.env.SCALE_PHAROS||0)
const colosseum=Number(process.env.SCALE_COLOSSEUM||0)
const arena=Number(process.env.SCALE_ARENA||0)
const ocean=Number(process.env.SCALE_OCEAN||0)
const babel=Number(process.env.SCALE_BABEL||0)
const ishtar=Number(process.env.SCALE_ISHTAR||0)
const riders=process.env.SCALE_RIDERS
const siege=!!process.env.SCALE_SIEGE
const housing=Number(process.env.SCALE_HOUSE||0)
const hall=process.env.HALL||'barracks'
assert.ok(['barracks','archery','stable','siege','hospital','temple','university','granary','settlement','town','capital'].includes(hall))
const compactTown=hall==='town'&&process.env.SCALE_COMPACT==='1'
const trainingYard=hall==='stable'||hall==='siege'
const barracks=Number(process.env.SCALE_BARRACKS||0)
const scenes={
  barracks:{
    epoch:barracks,center:11.5,distances:hall==='town'&&barracks>=12?[45,33,24]:['town','capital'].includes(hall)?[45,33]:[37,hall==='barracks'?17:hall==='temple'?26:21],suffix:'-'+hall+'-'+barracks+(compactTown?'-compact':''),
    positions:compactTown?[[-18,14.4],[-20,14.5],[-15,14.4],[-12.6,15.8]]:trainingYard?[[-15,15.65],[-14,16],[-20.8,15.85],[-13,15.85]]:hall==='archery'?[[-18,12.85],[-17.18,13.4],[-20.65,15.8],[-14.9,15.8]]:[[-18,15.55],[-20,15.65],[-14.5,15.8],[-12.6,15.8]],
    buildings:[[300,hall,-18,12],[301,'house',-6,12]]
  },
  housing:{
    epoch:housing,center:13.9,distances:[31,11],suffix:'-house-'+housing,
    positions:[[-18.92,15.22],[-16.4,15.1],[-20.9,14.7],[-14.2,15.2]],
    buildings:[[300,'house',-18,12],[301,'house',-28,12],[302,'house',-8,12]]
  },
  siege:{
    epoch:6,center:11.6,distances:[36,22],suffix:'-siege'+(process.env.SCALE_BASELINE?'-before':''),
    positions:[[-22.7,13.6],[-19.9,13.6],[-16.6,13.6],[-13.5,13.6]],
    buildings:[[300,'wall',-18,10.2],[301,'wall',-16.2,10.2],[302,'wall',-14.4,10.2]]
  },
  riders:{
    epoch:6,center:11.5,distances:[38,18],suffix:'-riders-'+riders,
    positions:[[-19.55,13.2],[-16.45,13.2],[-21.9,13.5],[-14.1,13.5]],
    buildings:[[300,'gate',-18,12],[301,'wall',-20.5,12],[302,'wall',-15.5,12]]
  },
  babel:{
    epoch:babel,center:9.3,distances:[38,27],suffix:'-babel-'+babel+(process.env.SCALE_BASELINE?'-before':''),
    positions:[[-20.14,15.2],[-19.18,16.05],[-16.2,15.18],[-14.8,14.4]],
    buildings:[[300,'babel',-18,12]]
  },
  ishtar:{
    epoch:ishtar,center:12.9,distances:[34,17],suffix:'-ishtar-'+ishtar+(process.env.SCALE_BASELINE?'-before':''),
    positions:[[-18.42,14.55],[-17.54,14.55],[-20.22,14.24],[-15.72,14.24]],
    buildings:[[300,'ishtar',-18,12]]
  },
  ocean:{
    epoch:ocean,center:-514,distances:[40,20],suffix:'-ocean-'+ocean+(process.env.SCALE_BASELINE?'-before':''),
    positions:[[-20.2,-519.9],[-15.9,-520.2],[-14.8,-520.6],[-21.45,-519.6]],
    buildings:[[300,'navalYard',-18,-519.5]]
  },
  arena:{
    epoch:arena,center:15.5,distances:[63,26],suffix:'-arena-'+arena,
    positions:[[-18.79,22.17],[-17.18,22.19],[-21.45,21.88],[-14.64,21.95]],
    buildings:[[300,'colosseum',-18,12]]
  },
  colosseum:{
    epoch:colosseum,center:13.6,distances:[36,18],suffix:'-colosseum-'+colosseum,
    positions:[[-18.72,15.59],[-17.46,15.56],[-21.45,14.23],[-14.64,14.4]],
    buildings:[[300,'colosseum',-18,12]]
  },
  pharos:{
    epoch:pharos,center:12.9,distances:[39,21],suffix:'-pharos-'+pharos,
    positions:[[-18.69,16.08],[-17.42,16.03],[-21.08,14.74],[-14.93,14.7]],
    buildings:[[300,'pharos',-18,12]]
  },
  alexandria:{
    epoch:alexandria,center:13.6,distances:[35,15],suffix:'-alexandria-'+alexandria,
    positions:[[-18.75,15.42],[-17.42,15.38],[-20.66,15.2],[-15.17,14.85]],
    buildings:[[300,'alexandria',-18,12]]
  },
  zeus:{
    epoch:zeus,center:13.9,distances:[35,17],suffix:'-zeus-'+zeus,
    positions:[[-18.6,16.12],[-17.42,16.12],[-20.32,14.7],[-15.72,14.62]],
    buildings:[[300,'zeus',-18,12]]
  },
  motors:{
    epoch:13,center:-2.3,distances:[26,10],suffix:'-motors',
    positions:[[-20.6,-3.78],[-19.1,-3.76],[-16.9,-3.76],[-15.4,-3.78]],buildings:[]
  },
  marine:{
    epoch:Math.abs(marine),center:marine>0?5.4:-4,distances:[31,13],suffix:'-marine-'+marine,
    positions:marine>0?[[-18.64,6.42],[-17.41,6.42],[-20,5.55],[-16,5.55]]:
      [[-19.96,-4.24],[-16.04,-4.24],[-20.96,-4.1],[-15.04,-4.1]],
    buildings:[[300,'navalYard',-18,marine>0?4.5:-4.5]]
  },
  dock:{
    epoch:dock,center:4.5,distances:[28,16,11],suffix:'-dock-'+dock+(process.env.SCALE_BASELINE?'-before':''),
    positions:[[-18.55,6.25],[-17.45,6.25],[-20.1,5.65],[-15.9,5.65]],
    buildings:[[300,'dock',-18,4.5]]
  },
  stag:{
    epoch:3,center:12,distances:[25,8],suffix:'-stag',
    positions:[[-20.24,12.12],[-15.32,12.08],[-21.18,11.8],[-14.33,12]],buildings:[]
  },
  plot:{
    epoch:plot,center:12,distances:ring?[62,15,62]:[38,15],suffix:(ring?'-ring-':'-plot-')+plot,
    positions:ring?[[-5.5,12],[-5.5,14.4],[-8.4,12],[-10,12]]:
      [[-18,12],[-18,14.4],[-15.1,12],[-22.2,12]],
    buildings:ring?[[301,'granary',-18,12],...Array.from({length:8},(_,i)=>
      [310+i,'farm',-18+12.5*Math.cos(i*Math.PI/4),12+12.5*Math.sin(i*Math.PI/4)])]:
      [[300,'farm',-18,12],[301,'granary',-30.5,12]]
  },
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
  fighter:{
    epoch:fighter>=4?13:11,center:15.2,distances:[52,32],suffix:'-fighter-'+fighter+(process.env.SCALE_BASELINE?'-before':''),
    positions:[[-19.5,13.0],[-16.5,13.0],[-21.5,13.4],[-14.5,13.4]],
    buildings:[[300,'airfield',-18,12]]
  },
  range:{
    epoch:range,center:13,distances:[25,8],suffix:'-range-'+range,
    positions:[[-17.45,12.58],[-16,14.4],[-20.8,12],[-21,14.8]],
    buildings:[[300,'archery',-18,12]]
  },
  village:{
    epoch:3,center:12.8,distances:[21,8],suffix:'',
    positions:[[-18.32,13.55],[-17.13,13.38],[-20.8,12],[-13.65,14.4]],
    buildings:[[300,'house',-18,12],[301,'barracks',-23,12],[302,'archery',-14,12]]
  }
}
const selected=Object.entries({barracks,housing,range,siege,riders,babel,ishtar,ocean,field,fighter,fort,yard,care,academy,grain,plot,stag,marine,dock,motors,zeus,alexandria,pharos,colosseum,arena})
  .filter(([,enabled])=>enabled)
assert.ok(selected.length<=1)
const {epoch,center,distances,suffix,positions,buildings}=scenes[selected[0]?.[0]??'village']
const dir='build/scale-'+new URL(origin).port+suffix
await mkdir(dir,{recursive:true})
const game=createGame(2,{profile:'AoC',startEpoch:epoch,...ocean?{mapType:'generated',mapSize:8,terrainKind:1,seed:42}:arena||housing||barracks||plot||fighter?{mapType:'generated',mapSize:8,terrainKind:3,seed:42}:{}})
const citizens=game.entities.filter(e=>e.type==='villager'&&e.owner===0).slice(0,4)
for(const [i,e] of citizens.entries())[e.x,e.z]=positions[i]
game.entities=[...citizens]
if(ocean){
  const large=!process.env.SCALE_BASELINE
  game.submarines=large?4:3
  game.entities.push({type:'boat',id:304,owner:0,x:-18,z:large?-509.5:-514,hp:1000,maxHp:1000,
    hunter:true,hunterLevel:(ocean-10)/2,facing:Math.PI/2,...large?{ocean:true}:{}})
}
if(motors)for(const level of [3,4])game.entities.push({type:'boat',owner:0,id:300+level,
  x:level===3?-19.85:-16.15,z:-1.4,hp:100,maxHp:100,level,facing:Math.PI/2})
if(stag)game.entities.push({type:'deer',owner:-1,id:-2,x:-18.64,z:12,hp:12,maxHp:12,facing:1.04})
if(trainingYard&&barracks)game.entities.push({type:'soldier',unit:hall==='stable'?'war-elephant':'heavy-siege-tower',id:305,x:-18,z:15.5,owner:0,hp:100,maxHp:100,facing:0})
if(riders)for(const [i,unit] of [riders,'cavalry-archer','chariot-archer'].entries())
  game.entities.push({type:'soldier',unit,id:305+i,x:[-18,-20.65,-15.35][i],z:i?14.1:12,owner:0,hp:74,maxHp:100})
if(siege)for(const [i,unit,x,z,facing] of [
  [0,'ram',-21.3,12.5,0],
  [1,'heavy-ram',-18.3,12.5,0],
  [2,'siege-tower',-15.4,12.2,Math.PI],
  [3,'heavy-siege-tower',-12.5,12.2,Math.PI],
])game.entities.push({type:'soldier',unit,id:305+i,x,z,owner:0,hp:190,maxHp:275,facing,...i>=2?{passengers:[{id:400+i,type:'soldier',unit:'spearman',owner:0,hp:85,maxHp:85}]}:{}})
if(fort)game.entities.push({type:'soldier',unit:'cavalry-archer',id:305,x:-18,z:12,owner:0,hp:100,maxHp:100})
for(const [id,type,x,z] of buildings)
  game.entities.push({type,id,x,z,owner:0,hp:450,maxHp:450,queue:[],...arena?{arena:2}:housing||barracks||plot?{housing:type==='town'&&compactTown?undefined:type==='house'||type==='farm'?1:2}:{}})
if(fighter)game.aviation=4
const state=playerView(game,0,updateVision(game)[0])
if(fighter){
  state.aviation=4
  state.aircraft=[{id:1,owner:0,x:-11.5,z:16.26,facing:Math.PI/2,hp:500,level:fighter-1}]
}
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
    const {Scene,Box3,Vector3}=await import('three')
    const {moraleZones}=await import('/morale.js')
    const canvas=document.querySelector('#world')
    const client=await view(canvas,document.querySelector('#map'))
    let scene,activeCamera
    const render=Scene.prototype.onAfterRender
    Scene.prototype.onAfterRender=function(renderer,s,camera){
      render.call(this,renderer,s,camera)
      if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera){scene=this;activeCamera=camera}
    }
    if(state.entities.some(e=>e.type==='deer')){
      client.playbackTime(0,0)
      const {kernel}=await import('/kernel.js')
      const frame=()=>new Promise(resolve=>canvas.addEventListener('earth-render',resolve,{once:true}))
      window.fallStag=async(tick,mode)=>{
        const next=structuredClone(state)
        next.tick=tick
        const deer=next.entities.find(e=>e.type==='deer')
        deer.x+=1.02
        if(mode==='hidden')next.entities=next.entities.filter(e=>e!==deer)
        else if(mode!=='live')Object.assign(deer,{type:'carcass',hp:120,maxHp:120,born:57})
        if(mode==='reload')client.reset()
        client.playbackTime(tick,0)
        client.sync(next,[],moraleZones(next.entities,next.settings.moraleMode))
        await frame()
        const node=scene.children.find(n=>n.userData.id===deer.id)
        if(!node)return null
        const roll=node.getObjectByName('body').rotation.z
        await frame()
        if(roll!==node.getObjectByName('body').rotation.z)throw Error('Pose drift while paused')
        return roll
      }
      window.walkStag=async()=>{
        const raised=new Set()
        let x=state.entities.find(e=>e.type==='deer').x
        for(let tick=39;tick<57;tick++){
          x+=kernel.deer_stride(tick,0)
          const next=structuredClone(state)
          next.tick=tick
          next.entities.find(e=>e.type==='deer').x=x
          client.playbackTime(tick,0)
          client.sync(next,[],moraleZones(next.entities,next.settings.moraleMode))
          await new Promise(resolve=>canvas.addEventListener('earth-render',resolve,{once:true}))
          const deer=scene.children.find(n=>n.userData.type==='deer')
          if(Math.abs(deer.position.x-x)>1e-6)throw Error('Stale replay position')
          if(tick<46)continue
          let planted=0
          deer.traverse(part=>{
            if(part.name!=='hoof')return
            const gap=new Box3().setFromObject(part,true).min.y-deer.position.y
            if(Math.abs(gap)<.001)planted++
            if(gap>.035)raised.add(part)
          })
          if(planted<3)throw Error('Missing ground contact at '+tick)
        }
        return raised.size
      }
    }
    client.sync(state,state.entities.filter(e=>e.type==='soldier'&&e.hp<e.maxHp).map(e=>e.id),moraleZones(state.entities,state.settings.moraleMode))
    client.center.set(-18,0,center)
    if(state.submarines===4&&state.entities.some(e=>e.ocean)){
      window.selectHull=()=>{
        const hull=scene.children.find(n=>n.userData.id===304)
        const hits=[-.62,0,.62].map(offset=>{
          const p=hull.localToWorld(new Vector3(0,0,offset*hull.userData.bow)).project(activeCamera)
          return client.pick((p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2).id
        })
        client.sync(state,[304],moraleZones(state.entities,state.settings.moraleMode))
        return hits
      }
      window.previewYard=async()=>{
        const {terrainHeight}=await import('/terrain-rules.js')
        const yard=state.entities.find(e=>e.type==='navalYard')
        const v=new Vector3(yard.x,terrainHeight(state.settings,yard.x,yard.z),yard.z).project(activeCamera)
        const next={...state,entities:state.entities.filter(e=>e.type==='villager')}
        client.sync(next,[],moraleZones(next.entities,next.settings.moraleMode))
        client.preview('navalYard',0)
        return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]
      }
      window.basin=()=>{
        const b=scene.getObjectByName('turning-basin')
        if(b?.visible&&b.parent.visible)return {radius:b.scale.x,at:b.getWorldPosition(new Vector3()).toArray()}
      }
    }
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
      let door
      if(state.entities.some(e=>e.type==='house')){
        const wood=scene.children.find(n=>n.userData.type==='house').getObjectByName('wood')
        const vertices=wood.geometry.attributes.position
        const face=[],front=state.housing>=1?2.062:.762
        // Front edges of the seven boards, as in house.test.js. Measure
        // after every parent transform, including any renderer scaling.
        for(let i=0;i<vertices.count;i++)if(Math.abs(vertices.getZ(i)-front)<.00001)
          face.push(new Vector3().fromBufferAttribute(vertices,i))
        const size=new Box3().setFromPoints(face).getSize(new Vector3())
        const world=wood.getWorldScale(new Vector3())
        door={width:size.x*world.x,height:size.y*world.y}
      }
      if(distance>=16&&state.entities.some(e=>e.type==='dock')){
        const pier=scene.children.find(n=>n.userData.id===300)
        const point=new Vector3()
        pier.traverse(mesh=>{
          if(!mesh.isMesh)return
          const p=mesh.geometry.attributes.position
          for(let i=0;i<p.count;i++){
            point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).project(activeCamera)
            if(Math.abs(point.x)>.99||Math.abs(point.y)>.99)throw Error('cropped dock at '+distance+' m')
          }
        })
      }
      const entrance=scene.getObjectByName(state.entities.find(e=>e.id===300)?.type+'-door')
      const gate=entrance&&new Box3().setFromObject(entrance,true).getSize(new Vector3()).toArray()
      // Verify that scene transforms do not shrink the measured entrances.
      for(const type of ['babel','ishtar','alexandria','zeus','pharos','colosseum']){
        if(!state.entities.some(e=>e.type===type))continue
        const finish=['babel','ishtar','colosseum'].includes(type)?'clay':'wood'
        const part=scene.getObjectByName(type+'-'+finish)
        const scale=part.getWorldScale(new Vector3())
        if(scale.toArray().some(v=>Math.abs(v-1)>1e-5))throw Error(type+' world scale '+scale.toArray())
      }
      const fields=scene.children.filter(n=>n.userData.type==='farm')
      let triangles=0
      for(const field of fields)field.traverse(mesh=>{
        if(mesh.isMesh&&mesh.name.startsWith('field-'))
          triangles+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3
      })
      const airGroup=scene.getObjectByName('aircraft')
      let aircraft
      if(airGroup?.children.length){
        const model=airGroup.children[0].children[0]
        const bounds=new Box3().setFromObject(model,true)
        const size=bounds.getSize(new Vector3())
        const point=new Vector3()
        model.traverse(mesh=>{
          if(!mesh.isMesh)return
          const p=mesh.geometry.attributes.position
          for(let i=0;i<p.count;i++){
            point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).project(activeCamera)
            if(Math.abs(point.x)>.99||Math.abs(point.y)>.99)throw Error('cropped fighter at '+distance+' m')
          }
        })
        aircraft={
          span:+size.z.toFixed(3),
          length:+size.x.toFixed(3),
          height:+size.y.toFixed(3),
          minY:+bounds.min.y.toFixed(3),
          maxY:+bounds.max.y.toFixed(3)
        }
      }
      return {fields:fields.length,triangles,distance:client.listener().distance,heights,door,gate,aircraft,fps:Math.round(60000/(frames.at(-1)-frames[0]))}
    }
  },{state,center})
  for(const distance of distances){
    const result=await page.evaluate(d=>window.inspectScale(d),distance)
    console.log(result)
    await page.screenshot({path:dir+'/'+distance+'.jpg',quality:94})
    assert.equal(result.heights.length,4)
    if(plot){
      const plots=ring?8:1
      assert.equal(result.fields,plots)
      if(distance>=38)assert.ok(result.triangles>0&&result.triangles<9200*plots)
      else assert.ok(result.triangles>30000&&result.triangles<34000*plots)
    }
    if(barracks){
      const [width,height]=result.gate
      assert.ok(Math.abs(width-(trainingYard?1.1:1.8))<.01&&Math.abs(height-2.2)<.01)
      assert.ok(height-Math.max(...result.heights)>.2)
    }
    if(!process.env.SCALE_BASELINE&&buildings.some(([,type])=>type==='house')){
      const {width,height}=result.door
      assert.ok(width>=.82&&width<=.86)
      assert.ok(height>=2&&height<=2.05)
      assert.ok(height-Math.max(...result.heights)>=.1)
    }
    if(!process.env.SCALE_BASELINE)for(const h of result.heights)assert.ok(h>1.5&&h<2.1)
  }
  if(ocean&&!process.env.SCALE_BASELINE){
    assert.deepEqual(await page.evaluate(()=>window.selectHull()),[304,304,304])
    await page.waitForTimeout(250)
    await page.screenshot({path:dir+'/selected.jpg',quality:94})
    await page.mouse.move(...await page.evaluate(()=>window.previewYard()))
    await page.waitForFunction(()=>window.basin(),null,{timeout:5000})
    const {radius,at}=await page.evaluate(()=>window.basin())
    assert.equal(radius,6.65)
    assert.ok(Math.hypot(at[0]+18,at[2]+509.5)<.2,JSON.stringify(at))
    await page.screenshot({path:dir+'/preview.jpg',quality:94})
  }
  if(stag){
    assert.equal(await page.evaluate(()=>window.walkStag()),4)
    await page.screenshot({path:dir+'/walk.jpg',quality:94})
    const pose=(tick,mode)=>page.evaluate(([t,m])=>window.fallStag(t,m),[tick,mode])
    let previous=0
    for(let i=0;i<=9;i++){
      const roll=await pose(57+i)
      assert.ok(roll!==null&&roll>=previous-1e-8)
      if(i===0)assert.ok(Math.abs(roll)<1e-8)
      if(i===4)assert.ok(roll>.35&&roll<1)
      if([0,4,6,9].includes(i))await page.screenshot({path:dir+'/fall-'+i+'.jpg',quality:94})
      previous=roll
    }
    assert.ok(Math.abs(previous-Math.PI/2)<1e-8)
    const settled=async(tick,mode)=>assert.ok(Math.abs(await pose(tick,mode)-Math.PI/2)<1e-8)
    await settled(60,'reload')
    await pose(56,'live')
    await settled(59)
    await pose(55,'live')
    assert.equal(await pose(56,'hidden'),null)
    await settled(57)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
