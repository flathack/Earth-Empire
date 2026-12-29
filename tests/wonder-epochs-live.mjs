import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

const kinds=['babel','ishtar','zeus','alexandria','pharos','colosseum']
function snapshot(profile){
  const game=createGame(2,{profile,startEpoch:3,stock:'river'})
  const ids=[],foreign=[]
  for(const [i,kind] of kinds.entries()){
    let id=game.nextId++
    ids.push(id)
    game.entities.push({id,type:kind,owner:0,x:-12-i*2,z:11,hp:450,maxHp:450})
    id=game.nextId++
    ids.push(id)
    foreign.push(id)
    game.entities.push({id,type:kind,owner:1,x:-12+i*.5,z:8.4,hp:450,maxHp:450})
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
    await page.route('**/wonder-epoch-voyage',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/wonder-epoch-voyage')
    const result=await page.evaluate(async({before,after,ids,foreign,kinds})=>{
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
      if(initial.length!==12||!initial.every(n=>n.userData.epoch===3))throw Error('initial wonders missing')
      const counts=new Map(initial.map(n=>[n.userData.id,verts(n)]))
      client.preview('babel',0)
      document.querySelector('#world').dispatchEvent(new PointerEvent('pointermove',{clientX:innerWidth/2,clientY:innerHeight/2}))
      await wait()
      const ghosts=()=>scene.children.filter(n=>n.visible&&n.userData.previewStyle!==undefined)
      if(ghosts().length!==1||ghosts()[0].userData.previewStyle!==0)throw Error('missing early wonder preview')
      sync(after);await wait()
      if(ghosts().length!==1||ghosts()[0].userData.previewStyle!==3)throw Error('stale wonder preview')
      for(const kind of kinds){
        client.preview(kind,0)
        await wait()
        if(ghosts().length!==1||ghosts()[0].userData.previewStyle!==3)throw Error('cached preview not modern for '+kind)
      }
      const changed=nodes()
      if(changed.length!==12)throw Error('changed wonders missing')
      let own=0,kept=0
      for(const node of changed){
        if(foreign.includes(node.userData.id)){
          if(node.userData.epoch!==3||verts(node)!==counts.get(node.userData.id))throw Error('foreign wonder used secret epoch')
          kept++
        }else{
          if(node.userData.epoch!==12||verts(node)===counts.get(node.userData.id))throw Error('own wonder did not switch style')
          if(!node.children.at(-1).visible)throw Error('selection lost')
          own++
        }
      }
      return {own,kept}
    },{...snapshot(profile),kinds})
    assert.deepEqual(result,{own:6,kept:6})
    assert.deepEqual(errors,[])
    console.log(profile,'verified all six wonder epoch switches, preview and foreign privacy')
    await page.close()
  }
}finally{await browser.close()}
