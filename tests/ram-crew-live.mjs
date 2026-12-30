import {command,step,createGame} from '../src/sim.js'
import {recordFrom,recordOrder,replayCursor,checksum} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

function battle(profile,startEpoch,unit){
  const game=createGame(2,{profile,startEpoch,stock:'deathmatch'})
  const ram=game.entities.find(e=>e.id===7),enemy=game.entities.find(e=>e.id===31)
  Object.assign(ram,{unit,x:-31,z:15,hp:8,maxHp:startEpoch===4?275:325,facing:Math.PI/2})
  Object.assign(enemy,{x:-25,z:23,order:null})
  const wall={id:game.nextId++,type:'wall',owner:1,x:-22,z:15,hp:450,maxHp:450,buildLeft:0}
  game.entities.push(wall)
  let fog=updateVision(game),hit
  const data={game,replay:recordFrom(game,fog)}
  function send(player,cmd){
    assert.equal(command(game,player,cmd),null)
    recordOrder(data,player,1,cmd)
  }
  send(0,{type:'attack',ids:[ram.id],target:wall.id})
  while(game.tick<150&&ram.hp){
    step(game)
    fog=updateVision(game,fog)
    if(!hit&&ram.shot)hit=game.tick
    if(game.tick===41)send(1,{type:'attack',ids:[enemy.id],target:ram.id})
  }
  assert.ok(hit&&ram.hp<=0)
  const seek=replayCursor(data.replay)
  assert.equal(checksum(seek(game.tick).game),checksum(game))
  return [12,hit,game.tick-1,game.tick].map(t=>{
    const {game,fog}=seek(t)
    return structuredClone(playerView(game,0,fog[0]))
  })
}

try{
  await mkdir('build/crew',{recursive:true})
  for(const [profile,epoch,unit] of [['EE',4,'ram'],['AoC',6,'heavy-ram']]){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.route('**/ram-replay',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <style>body{margin:0}#map{display:none}</style>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/ram-replay')
    await page.exposeFunction('capture',name=>page.screenshot({path:'build/crew/'+profile+'-'+name+'.jpg',quality:94}).then(()=>true))
    await page.evaluate(async frames=>{
      const {Scene}=await import('three')
      const {view}=await import('/view.js')
      const {moraleZones}=await import('/morale.js')
      const world=document.querySelector('#world')
      const client=await view(world,document.querySelector('#map'))
      const original=Scene.prototype.onAfterRender
      let scene
      Scene.prototype.onAfterRender=function(renderer,s,camera){
        original.call(this,renderer,s,camera)
        if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera)scene=this
      }
      const wait=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      const wreck=()=>scene.children.find(n=>n.userData.body===7)?.getObjectByName('ram-wreck')
      const sync=async state=>{
        client.playbackTime(state.tick,0)
        client.sync(state,[],moraleZones(state.entities,state.settings.moraleMode))
        const ram=state.entities.find(e=>e.id===7)
        if(ram)client.center.set(ram.x-.65,0,ram.z-.85)
        await wait()
      }
      world.dispatchEvent(new WheelEvent('wheel',{deltaY:-1800}))
      for(const [i,state] of frames.entries()){
        if(i<3)client.reset()
        await sync(state)
        if(i<3&&!scene.getObjectByName('ram-operator-left'))throw Error('missing crew')
        if(i<2)await window.capture(i?'strike':'march')
      }
      if(!wreck()||scene.getObjectByName('ram-operator-left'))throw Error('wrong wreck')
      const end=frames.at(-1)
      for(const [offset,name] of [[3,'collapse'],[13,'wreck'],[62,null]]){
        client.playbackTime(end.tick+offset,0)
        await wait()
        if(Boolean(wreck())!==Boolean(name))throw Error('wreck lifetime '+offset)
        if(name)await window.capture(name)
      }
      client.reset()
      await sync(end)
      if(wreck())throw Error('wreck after seek')
    },battle(profile,epoch,unit))
    assert.deepEqual(errors,[])
    await page.close()
    console.log(profile,unit,'replay OK')
  }
}finally{await browser.close()}
