import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

function snapshot(profile){
  const game=createGame(2,{profile,startEpoch:3,stock:'river'})
  const forts=[['wall',-16,9],['gate',-14.68,9.99],['tower',-20,9]]
  const ids=[]
  for(const [type,x,z] of forts){
    const id=game.nextId++
    ids.push(id)
    game.entities.push({id,type,owner:0,x,z,hp:450,maxHp:450})
  }
  let fog=updateVision(game)
  const before=structuredClone(playerView(game,0,fog[0]))
  game.players[0].epoch=12
  fog=updateVision(game,fog)
  const after=structuredClone(playerView(game,0,fog[0]))
  return {before,after,ids}
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    const page=await browser.newPage({viewport:{width:800,height:500}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.route('**/fort-epoch-voyage',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/fort-epoch-voyage')
    const result=await page.evaluate(async({before,after,ids})=>{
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
      if(initial.length!==3||!initial.every(n=>n.children[0].name==='fort-masonry'))throw Error('initial forts missing')
      const look=new Map(initial.map(n=>[n.userData.id,n.children[0].geometry.attributes.color.array.slice()]))
      client.preview('wall',0)
      const canvas=document.querySelector('#world')
      canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:innerWidth/2,clientY:innerHeight/2}))
      const point=client.ground(innerWidth/2,innerHeight/2)
      client.wallAnchor({x:point.x-6,z:point.z})
      const ghosts=()=>scene.children.filter(n=>n.visible&&n.userData.previewStyle!==undefined)
      await wait()
      const line=ghosts()
      if(line.length<2||line.some(n=>n.userData.previewStyle!==0))throw Error('missing early wall line')
      sync(after);await wait()
      const modern=ghosts()
      if(modern.length!==line.length||modern.some(n=>n.userData.previewStyle!==3)||
        modern[0].children[0].geometry===line[0].children[0].geometry)throw Error('stale preview')
      const verifyTrim=node=>{
        const masonry=node.getObjectByName('fort-masonry'),trim=node.getObjectByName('fort-accents')
        if(!trim||trim.scale.x!==masonry.scale.x||trim.position.x!==masonry.position.x)
          throw Error('detached wall trim')
      }
      for(const section of modern)verifyTrim(section)
      client.preview('wall',0)
      await wait()
      if(ghosts().length!==1||ghosts()[0].userData.previewStyle!==3)throw Error('stale cached preview')
      const changed=nodes()
      const end=changed.find(n=>n.userData.id===ids[0])
      verifyTrim(end)
      if(Math.abs(end.rotation.y+Math.atan2(.99,1.32))>1e-6||
        Math.abs(end.children[0].position.x-(1.65-1.36-.905)/2)>1e-6)
        throw Error('detached gate end')
      if(changed.length!==3)throw Error('changed forts missing')
      for(const node of changed){
        const current=look.get(node.userData.id)
        const next=node.children[0].geometry.attributes.color.array
        if(current&&current.length===next.length&&current.every((v,i)=>v===next[i]))throw Error('epoch did not change masonry')
        if(!node.children.at(-1).visible)throw Error('selection lost')
      }
      const existing=new Set(scene.children)
      sync({...after,tick:after.tick+1,entities:after.entities.filter(e=>e.id!==ids[0])})
      await wait()
      const rubble=scene.children.find(n=>!existing.has(n)&&n.position.x===-16&&n.position.z===9)
      if(!rubble||Math.abs(rubble.rotation.y-end.rotation.y)>1e-6)throw Error('lost wall axis at destruction')
      return {count:changed.length}
    },snapshot(profile))
    assert.equal(result.count,3)
    assert.deepEqual(errors,[])
    console.log(profile,'verified own fort epoch switch and preserved selection')
    await page.close()
  }
}finally{await browser.close()}
