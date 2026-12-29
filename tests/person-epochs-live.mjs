import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

function snapshot(profile){
  const game=createGame(2,{profile,startEpoch:3,stock:'river'})
  const rows=[['villager',0,-13,10],['soldier',0,-15,10.5],['priest',0,-17,10.5],['prophet',0,-19,10.5],
    ['soldier',0,-16,12,'cavalry-archer'],['villager',1,-11.5,8.4],['soldier',1,-12.5,8.2],
    ['priest',1,-13.5,8.2],['prophet',1,-14.5,8.2],['soldier',1,-15.5,8.2,'cavalry-archer']]
  const ids=[],foreign=[]
  for(const [type,owner,x,z,unit] of rows){
    const id=game.nextId++
    ids.push(id)
    if(owner===1)foreign.push(id)
    game.entities.push({id,type,owner,x,z,hp:100,maxHp:100,...(unit?{unit}:{})})
  }
  let fog=updateVision(game)
  const before=structuredClone(playerView(game,0,fog[0]))
  if(before.players[1]!==null)throw Error('foreign player leaked before switch')
  game.players[0].epoch=12
  game.players[1].epoch=12
  fog=updateVision(game,fog)
  const after=structuredClone(playerView(game,0,fog[0]))
  if(after.players[1]!==null)throw Error('foreign player leaked after switch')
  for(const item of after.entities.filter(e=>foreign.includes(e.id)))
    if(item.epoch!==undefined)throw Error('foreign epoch leaked')
  return {before,after,ids,foreign}
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    const page=await browser.newPage({viewport:{width:800,height:500}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.route('**/person-epoch-voyage',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/person-epoch-voyage')
    const result=await page.evaluate(async({before,after,ids,foreign})=>{
      const {Scene}=await import('three')
      const {view}=await import('/view.js')
      const {moraleZones}=await import('/morale.js')
      const client=await view(document.querySelector('#world'),document.querySelector('#map'))
      const original=Scene.prototype.onAfterRender
      let scene
      Scene.prototype.onAfterRender=function(renderer,s,camera){
        original.call(this,renderer,s,camera)
        if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera)scene=this
      }
      const sync=state=>client.sync(state,ids,moraleZones(state.entities,state.settings.moraleMode))
      const wait=async()=>{
        if(!scene)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        await new Promise(requestAnimationFrame)
      }
      const verts=node=>{let n=0;node.traverse(part=>{if(part.isMesh)n+=part.geometry.attributes.position.count});return n}
      const nodes=()=>scene.children.filter(n=>ids.includes(n.userData.id))
      sync(before);await wait()
      const initial=nodes()
      if(initial.length!==10||!initial.every(n=>n.userData.epoch===3))throw Error('initial figures missing')
      const counts=new Map(initial.map(n=>[n.userData.id,verts(n)]))
      sync(after);await wait()
      const changed=nodes()
      if(changed.length!==10)throw Error('changed figures missing')
      let own=0,kept=0
      for(const node of changed){
        if(foreign.includes(node.userData.id)){
          if(node.userData.epoch!==3||verts(node)!==counts.get(node.userData.id))throw Error('foreign figure used secret epoch')
          kept++
        }else{
          if(node.userData.epoch!==12||verts(node)===counts.get(node.userData.id))throw Error('own figure did not switch style')
          if(!node.children.at(-1).visible)throw Error('selection lost')
          own++
        }
      }
      return {own,kept}
    },snapshot(profile))
    assert.deepEqual(result,{own:5,kept:5})
    assert.deepEqual(errors,[])
    console.log(profile,'verified villager, soldier, priest, prophet and mounted rider epoch switches plus privacy')
    await page.close()
  }
}finally{await browser.close()}
