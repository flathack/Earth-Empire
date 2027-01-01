// Show every person, unit, ship and fighter that each epoch can field and
// require an external model (#366) for all of them. Run the install scripts
// first and set EARTH_URL. EPOCHS=7,8 limits the run.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {catalogue} from '../web/army.js'
import {fighter} from '../web/aviation.js'
import {frigates} from '../web/navy.js'
import {hunterOrder} from '../web/submarine.js'
import {kernel} from '../web/kernel.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081',dir=process.env.OUT||'build/epoch-lineup'
await mkdir(dir,{recursive:true})
const epochs=process.env.EPOCHS?.split(',').map(Number)??Array.from({length:15},(_,i)=>i+1)
const AoC={profile:'AoC'}
function scene(epoch,water){
  const game=createGame(2,{...AoC,startEpoch:epoch,...!water&&{mapType:'generated',mapSize:8,terrainKind:3,seed:42}})
  const first=game.entities.find(e=>e.type==='villager'&&e.owner===0)
  game.entities=[]
  let id=300
  const add=(type,x,z,extra={})=>game.entities.push({...first,type,id:id++,x,z,order:undefined,hp:100,maxHp:100,...extra})
  const row=(list,z,gap)=>list.forEach((e,i)=>add(e.type??'soldier',-22+(i-(list.length-1)/2)*gap,z,e))
  const looks=[]
  if(water){
    const upTo=(n,at)=>Array.from({length:n},(_,i)=>i).filter(i=>at(i)<=epoch)
    // The dock (5 is its fishing line) offers a refit once its epoch is reached.
    const refit=level=>!level||!!new Uint32Array(kernel.memory.buffer,kernel.fleet_quote(5,epoch,true,level-1),4)[0]
    const fleet=[...[0,1,2,3,4].filter(refit).map(level=>({level})),
      ...upTo(6,i=>i?kernel.ferry_epoch(i):2).map(ferryLevel=>({transport:true,ferryLevel})),
      ...upTo(frigates.length,i=>frigates[i].epoch).map(frigateLevel=>({warRaft:true,frigateLevel})),
      ...[0,1,2].filter(i=>hunterOrder('AoC',epoch,i)).map(hunterLevel=>({hunter:true,hunterLevel,level:0}))]
    fleet.forEach((boat,i)=>add('boat',-37+Math.floor(i/2)*6,i%2?1.6:-1.6,{...boat,facing:.5}))
    for(let i=0;i<Math.ceil(fleet.length/5);i++)looks.push(['schiffe'+(i+1),-34+i*16,0,15])
  }else{
    const units=[...catalogue('AoC').byId.values()].filter(u=>u.hero?u.from===epoch:u.from<=epoch&&epoch<=u.to)
    const machine=u=>/gun|tower|ram|stone-launcher/.test(u.gear)&&u.gear!=='machinegun'
    const people=units.filter(u=>!machine(u))
    row([...Array.from({length:12},()=>({type:'villager'})),...epoch>=3?[{type:'priest'},{type:'prophet'}]:[]],20,1.6)
    const half=Math.ceil(people.length/2)
    row(people.slice(0,half).map(u=>({unit:u.id})),16.5,2.3)
    row(people.slice(half).map(u=>({unit:u.id})),12.5,2.3)
    row(units.filter(machine).map(u=>({unit:u.id})),7,3.6)
    looks.push(['alle',-22,14,25],['menschen',-22,18.5,12])
  }
  const state=playerView(game,0,updateVision(game)[0])
  const wings=water?[]:[0,1,2,3,4,5].filter(i=>fighter(i).epoch<=epoch)
  if(wings.length){
    state.aircraft=wings.map((level,i)=>({id:level+1,owner:0,level,x:-22+(i-(wings.length-1)/2)*4,z:14,hp:999,facing:.35}))
    looks.push(['flugzeuge',-22,5,27])
  }
  return {state,looks}
}
const browser=await chromium.launch({args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const report={}
try{
  for(const epoch of epochs)for(const water of epoch<2?[false]:[false,true]){
    const {state,looks}=scene(epoch,water),problems=[]
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    page.on('pageerror',err=>problems.push(err.message))
    page.on('console',message=>{if(['error','warning'].includes(message.type()))problems.push(message.text())})
    await page.route('**/scale?*',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <style>body{margin:0}#world{width:100vw;height:100vh}#map{display:none}</style>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto(origin+'/scale?frameProbe=1&modelle=1')
    const shown=await page.evaluate(async state=>{
      const {view}=await import('/view.js'),{Scene}=await import('three'),{moraleZones}=await import('/morale.js')
      const canvas=document.querySelector('#world'),client=await view(canvas,document.querySelector('#map'))
      let scene
      const after=Scene.prototype.onAfterRender
      Scene.prototype.onAfterRender=function(r,s,camera){
        after.call(this,r,s,camera)
        if(!r.getRenderTarget()&&camera.isPerspectiveCamera)scene=this
      }
      const frame=()=>new Promise(done=>canvas.addEventListener('earth-render',done,{once:true}))
      const person=root=>root?.children.find(c=>c.isSkinnedMesh)?.material.name==='figur'
      const list=()=>[...state.entities.map(e=>{
        const node=scene.children.find(n=>n.userData.id===e.id),rider=node?.userData.rider
        const name=e.unit??(e.type==='boat'?JSON.stringify({level:e.level,transport:e.transport,ferryLevel:e.ferryLevel,warRaft:e.warRaft,frigateLevel:e.frigateLevel,hunterLevel:e.hunterLevel}):e.type)
        const asset=node?.userData.unitAsset
        return {name,external:rider?!!asset&&person(rider):!!asset||person(node)}
      }),...(state.aircraft??[]).map((e,i)=>({name:'fighter-'+e.level,external:!!scene.getObjectByName('aircraft')?.children[i]?.children[0]?.userData.unitAsset}))]
      window.look=async(x,z,distance)=>{
        client.center.set(x,0,z)
        canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:Math.log(distance/client.listener().distance)*1000}))
        for(let i=0;i<12;i++)await frame()
      }
      const limit=performance.now()+45000
      do{client.sync(state,[],moraleZones(state.entities,state.settings.moraleMode));await frame()}
      while(performance.now()<limit&&(!scene||list().some(f=>!f.external)))
      return list()
    },state)
    for(const [name,x,z,distance] of looks){
      await page.evaluate(([x,z,d])=>window.look(x,z,d),[x,z,distance])
      await page.screenshot({path:`${dir}/${String(epoch).padStart(2,'0')}-${name}.jpg`,quality:92})
    }
    await page.close()
    const missing=[...new Set(shown.filter(f=>!f.external).map(f=>f.name))]
    report[epoch+(water?' Wasser':' Land')]={shown:[...new Set(shown.map(f=>f.name))],missing,problems:[...new Set(problems)]}
    console.log('Epoche',epoch,water?'Wasser':'Land',shown.length+' Modelle',missing.length?'OHNE '+missing:'vollständig',...new Set(problems))
  }
  await writeFile(dir+'/report.json',JSON.stringify(report,null,2))
  for(const [name,r] of Object.entries(report)){
    assert.deepEqual(r.missing,[],name)
    assert.deepEqual(r.problems,[],name)
  }
}finally{await browser.close()}
