import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

function snapshot(profile){
  const game=createGame(2,{profile,startEpoch:3,stock:'river'})
  const homes=[['house',0,-13,10],['house',0,-15.5,11],['house',1,-14,8.5]]
  const ids=[],foreign=[]
  for(const [type,owner,x,z] of homes){
    const id=game.nextId++
    ids.push(id)
    if(owner===1)foreign.push(id)
    game.entities.push({id,type,owner,x,z,hp:450,maxHp:450})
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
    await page.route('**/house-epoch-voyage',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/house-epoch-voyage')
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
      sync(before);await wait()
      const nodes=()=>scene.children.filter(n=>ids.includes(n.userData.id))
      const initial=nodes()
      if(initial.length!==3||!initial.every(n=>n.children[0].name==='clay'&&n.userData.epoch===3))
        throw Error('initial houses missing')
      const reed=new Map(initial.map(n=>[n.userData.id,n.getObjectByName('reed')?.geometry]))
      client.preview('house',0)
      const canvas=document.querySelector('#world')
      canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:innerWidth/2,clientY:innerHeight/2}))
      await wait()
      const ghosts=()=>scene.children.filter(n=>n.visible&&n.userData.previewStyle!==undefined)
      const earlyGhost=ghosts()
      if(earlyGhost.length!==1||earlyGhost[0].userData.previewStyle!==0||!earlyGhost[0].getObjectByName('reed'))
        throw Error('missing early house preview')
      sync(after);await wait()
      const modernGhost=ghosts()
      if(modernGhost.length!==1||modernGhost[0].userData.previewStyle!==3||modernGhost[0].getObjectByName('reed'))
        throw Error('stale house preview')
      client.preview('house',0)
      await wait()
      if(ghosts().length!==1||ghosts()[0].userData.previewStyle!==3)throw Error('stale cached house preview')
      const changed=nodes()
      if(changed.length!==3)throw Error('changed houses missing')
      let own=0,kept=0
      for(const node of changed){
        if(foreign.includes(node.userData.id)){
          if(node.userData.epoch!==3||node.getObjectByName('reed')?.geometry!==reed.get(node.userData.id))
            throw Error('foreign house used secret epoch')
          kept++
        }else{
          if(node.userData.epoch!==12||node.getObjectByName('reed'))throw Error('own house did not switch to modern')
          if(!node.children.at(-1).visible)throw Error('selection lost')
          own++
        }
      }
      return {own,kept}
    },snapshot(profile))
    assert.deepEqual(result,{own:2,kept:1})
    assert.deepEqual(errors,[])
    console.log(profile,'verified own house epoch switch, selection and foreign epoch privacy')
    await page.close()
  }
}finally{await browser.close()}
