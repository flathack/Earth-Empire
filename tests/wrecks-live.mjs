import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {command,createGame,step} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

function voyage(profile){
  const game=createGame(2,{profile,startEpoch:13,stock:'deathmatch'})
  let fog=updateVision(game)
  const frames=[]
  const snap=()=>frames.push(structuredClone(playerView(game,0,fog[0])))
  const advance=()=>{step(game);fog=updateVision(game,fog);snap()}
  assert.equal(command(game,0,{type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891}),null)
  for(let i=0;i<120;i++){step(game);fog=updateVision(game,fog)}
  const dock=game.entities.find(e=>e.type==='dock'&&e.owner===0)
  assert.ok(dock)
  assert.equal(command(game,0,{type:'train',kind:'boat',ids:[dock.id]}),null)
  for(let i=0;i<60;i++){step(game);fog=updateVision(game,fog)}
  const own=game.entities.find(e=>e.type==='boat'&&e.owner===0)
  assert.ok(own)
  snap()
  const ownAt={x:own.x,z:own.z}
  own.hp=0
  advance()
  // A visible enemy boat whose whole neighbourhood stays visible must leave a wreck.
  const town=game.entities.find(e=>e.type==='town'&&e.owner===0)
  const enemy={type:'boat',id:game.nextId++,owner:1,x:town.x+3,z:town.z,hp:120,maxHp:120,facing:.5}
  game.entities.push(enemy)
  advance()
  assert.ok(frames.at(-1).entities.some(e=>e.id===enemy.id))
  const enemyAt={x:enemy.x,z:enemy.z}
  enemy.hp=0
  advance()
  // At the vision boundary a vanished boat could simply be hidden; no wreck.
  const width=100,vision=fog[0].vision
  let edge
  for(let row=1;row<99&&!edge;row++)for(let col=1;col<99;col++){
    if(vision[row*100+col]!=='2')continue
    let complete=true
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)
      if(vision[(row+dz)*100+col+dx]!=='2')complete=false
    if(!complete){edge={x:col-49.5,z:row-49.5};break}
  }
  assert.ok(edge)
  const hidden={type:'boat',id:game.nextId++,owner:1,x:edge.x,z:edge.z,hp:120,maxHp:120,facing:0}
  game.entities.push(hidden)
  advance()
  assert.ok(frames.at(-1).entities.some(e=>e.id===hidden.id))
  game.entities=game.entities.filter(e=>e!==hidden)
  advance()
  assert.ok(!frames.at(-1).entities.some(e=>e.id===hidden.id))
  return {frames,ownAt,enemyAt}
}

// The target remains alive and crosses the vision boundary by sailing
// one legal step. Only the server-filtered states reach the renderer.
function escape(profile){
  const game=createGame(2,{profile,startEpoch:2})
  for(const [owner,x] of [-39,-43.9].entries()){
    game.entities.push({type:'boat',id:game.nextId++,owner,x,z:0,warRaft:true,cooldown:0,hp:220,maxHp:220,facing:-Math.PI/2})
  }
  const enemy=game.entities.at(-1),fog=updateVision(game)
  const before=structuredClone(playerView(game,0,fog[0]))
  assert.ok(before.entities.some(e=>e.id===enemy.id))
  assert.equal(command(game,1,{type:'move',ids:[enemy.id],x:-48,z:0}),null)
  step(game)
  const after=playerView(game,0,updateVision(game,fog)[0])
  assert.equal(enemy.hp,220)
  assert.ok(game.entities.includes(enemy))
  assert.ok(!after.entities.some(e=>e.id===enemy.id))
  return {before,after,id:enemy.id}
}

await mkdir('build/wreck-fog',{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.GPU?
    ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
    ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.stack??err.message))
    await page.route('**/wreck-voyage',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <style>body{margin:0}#world{display:block;width:100vw;height:100vh}#map{display:none}</style>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/wreck-voyage')
    const result=await page.evaluate(async({frames,ownAt,enemyAt})=>{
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
      const wrecks=()=>scene?scene.children.filter(n=>n.userData.wreck!==undefined):[]
      for(const state of frames){
        const zones=moraleZones(state.entities,state.settings.moraleMode)
        client.sync(state,[],zones)
        if(!scene)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        await new Promise(requestAnimationFrame)
      }
      const nodes=wrecks()
      const near=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<1e-6
      const own=nodes.find(n=>near(n.position,ownAt)),enemy=nodes.find(n=>near(n.position,enemyAt))
      if(nodes.length!==2||!own||!enemy)throw Error('wrong wreck positions: '+nodes.length)
      client.sync(frames.at(-1),[],moraleZones(frames.at(-1).entities,frames.at(-1).settings.moraleMode))
      if(wrecks().length!==2)throw Error('duplicate wreck')
      client.reset()
      if(wrecks().length!==0)throw Error('wreck survived reset')
      const sync=s=>client.sync(s,[],moraleZones(s.entities,s.settings.moraleMode))
      const [before,after]=frames.slice(2,4)
      const fast={...before,settings:{...before.settings,speed:2}}
      const next={...after,settings:fast.settings,tick:before.tick+2}
      sync(fast)
      sync(next)
      if(wrecks().length!==1)throw Error('missing double-speed wreck')
      client.reset()
      client.playbackTime(before.tick,2)
      sync(fast)
      sync(next)
      if(wrecks().length)throw Error('wreck across a replay jump')
      client.reset()
      client.playbackTime()
      const players=[...before.players,null]
      sync({...before,players})
      sync({...after,players,entities:after.entities.filter(e=>e.owner!==1)})
      if(wrecks().length)throw Error('wreck on possible resignation')
      client.reset()
      sync({...before,players})
      sync({...after,players,entities:[...after.entities,{...before.entities.find(e=>e.owner===1&&e.type==='boat'),id:9999}]})
      if(wrecks().length!==1)throw Error('missing wreck with continuing contact')
      sync({...before,tick:after.tick+1,players:[null,before.players[0],null]})
      if(wrecks().length)throw Error('wreck survived viewer change')
      client.reset()
      // The next state can arrive several frames after a room change.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      window.departure=async({state,id})=>{
        sync(state)
        client.center.set(-42,0,0)
        const canvas=document.querySelector('#world')
        canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:1000*Math.log(13/client.listener().distance)}))
        await new Promise(resolve=>setTimeout(resolve,700))
        return {live:scene.children.some(n=>n.userData.id===id),wrecks:wrecks().length}
      }
      return {count:nodes.length}
    },voyage(profile))
    assert.equal(result.count,2)
    const {before,after,id}=escape(profile)
    for(const state of [before,after]){
      const seen=await page.evaluate(args=>window.departure(args),{state,id})
      assert.deepEqual(seen,{live:state===before,wrecks:0})
      await page.screenshot({path:'build/wreck-fog/'+profile+'-'+state.tick+'.jpg',quality:94})
    }
    assert.deepEqual(errors,[])
    console.log(profile,'verified own and visible enemy wrecks, hidden boundary and reset')
    await page.close()
  }
}finally{await browser.close()}
