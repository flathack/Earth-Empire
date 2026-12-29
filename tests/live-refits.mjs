import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {command,createGame,step} from '../src/sim.js'
import {checkpoint,recordFrom,recordOrder,replayCursor} from '../src/replay.js'
import {playerView,updateVision} from '../src/visibility.js'

function voyage(profile){
  const game=createGame(2,{profile,startEpoch:13,stock:'deathmatch'})
  const data={game,fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  function run(cmd,ticks){
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,data.replay.orders.length+1,cmd)
    for(let i=0;i<ticks;i++){
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
  }
  run({type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891},120)
  const ids=[game.entities.at(-1).id]
  run({type:'train',kind:'boat',ids},60)
  const id=game.entities.at(-1).id
  const frames=[]
  function capture({game,fog},level){
    const state=structuredClone(playerView(game,0,fog[0]))
    const boat=state.entities.find(e=>e.id===id)
    assert.equal(boat.level??0,level)
    frames.push({state,level})
  }
  capture(data,0)
  for(let level=1;level<=4;level++){
    run({type:'upgrade',kind:'boat',ids},90)
    capture(data,level)
  }
  const seek=replayCursor(data.replay,3)
  for(const level of [3,2,1,0,4])capture(seek(frames[level].state.tick),level)
  return {frames,id}
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    const page=await browser.newPage({viewport:{width:800,height:500}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.route('**/voyage',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/voyage')
    const result=await page.evaluate(async({frames,id})=>{
      const {Scene}=await import('three')
      const {view}=await import('/view.js')
      const {colors}=await import('/models.js')
      const {fishingModel}=await import('/fishing.js')
      const {moraleZones}=await import('/morale.js')
      const client=await view(document.querySelector('#world'),document.querySelector('#map'))
      // Clones share geometry with their template. Exclude the selection ring.
      function geometry(parts){
        const ids=[]
        for(const part of parts)part.traverse(n=>{if(n.isMesh)ids.push(n.geometry.uuid)})
        return ids.join(',')
      }
      const original=Scene.prototype.onAfterRender
      let scene
      Scene.prototype.onAfterRender=function(renderer,s,camera){
        original.call(this,renderer,s,camera)
        if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera)scene=this
      }
      const nodes=()=>scene.children.filter(n=>n.userData.id===id)
      const seen=new Set()
      for(const {state,level} of frames){
        const zones=moraleZones(state.entities,state.settings.moraleMode)
        client.sync(state,[id],zones)
        if(!scene)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        const [node]=nodes()
        const boat=state.entities.find(e=>e.id===id)
        const epoch=state.players[boat.owner]?.epoch??3
        const expected=geometry(fishingModel('boat',colors[boat.owner],false,level,epoch).children)
        if(nodes().length!==1||geometry(node.children.slice(0,-1))!==expected)throw Error('wrong hull '+level)
        if(!node.children.at(-1).visible||node.position.x!==boat.x||node.position.z!==boat.z)
          throw Error('selection or position lost at '+level)
        client.sync(state,[id],zones)
        if(nodes()[0]!==node)throw Error('rebuilt unchanged boat')
        seen.add(expected)
      }
      return seen.size
    },voyage(profile))
    assert.equal(result,5)
    assert.deepEqual(errors,[])
    console.log(profile,'verified five live hulls, replay rewind and forward seek')
    await page.close()
  }
}finally{await browser.close()}
