import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createGame,step} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

function voyage(profile){
  const game=createGame(2,{profile,startEpoch:4,stock:'river'})
  let fog=updateVision(game)
  const frames=[]
  const snap=()=>frames.push(structuredClone(playerView(game,0,fog[0])))
  const advance=()=>{step(game);fog=updateVision(game,fog);snap()}
  const own=game.entities.find(e=>e.owner===0&&e.type==='soldier')
  snap()
  const ownAt={x:own.x,z:own.z}
  own.hp=0
  advance()
  const town=game.entities.find(e=>e.owner===0&&e.type==='town')
  const enemy={type:'soldier',id:game.nextId++,owner:1,x:town.x+2,z:town.z+2,hp:85,maxHp:85,unit:'phalanx'}
  game.entities.push(enemy)
  advance()
  assert.ok(frames.at(-1).entities.some(e=>e.id===enemy.id))
  const enemyAt={x:enemy.x,z:enemy.z}
  enemy.hp=0
  advance()
  const shore=game.entities.find(e=>e.owner===0&&e.type==='soldier'&&e.hp>0)
  Object.assign(shore,{x:-10,z:4})
  advance()
  assert.ok(frames.at(-1).entities.some(e=>e.id===shore.id))
  // Simulate a unit vanishing at the shore (for example boarding a hidden boat).
  game.entities=game.entities.filter(e=>e!==shore)
  advance()
  return {frames,ownAt,enemyAt}
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    const page=await browser.newPage({viewport:{width:800,height:500}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.route('**/body-voyage',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/body-voyage')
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
      const bodies=()=>scene?scene.children.filter(n=>n.userData.body!==undefined):[]
      const sync=state=>{
        const zones=moraleZones(state.entities,state.settings.moraleMode)
        client.sync(state,[],zones)
        return zones
      }
      const wait=async()=>{
        if(!scene)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        await new Promise(requestAnimationFrame)
      }
      for(const state of frames){sync(state);await wait()}
      const nodes=bodies()
      const near=(a,b)=>Math.hypot(a.position.x-b.x,a.position.z-b.z)<1.5
      const own=nodes.find(n=>near(n,ownAt)),enemy=nodes.find(n=>near(n,enemyAt))
      if(nodes.length!==2||!own||!enemy)throw Error('wrong body count or positions: '+nodes.length)
      client.reset()
      if(bodies().length)throw Error('body survived reset')
      const [before,after]=frames.slice(2,4)
      const fast={...before,settings:{...before.settings,speed:2}}
      const next={...after,settings:fast.settings,tick:before.tick+2}
      sync(fast);sync(next);await wait()
      if(bodies().length!==1)throw Error('missing double-speed body')
      client.reset()
      client.playbackTime(before.tick,2)
      sync(fast);sync(next);await wait()
      if(bodies().length)throw Error('body across a replay jump')
      client.reset()
      client.playbackTime()
      const players=[...before.players,null]
      const multiBefore={...before,players}
      const multiAfter={...after,players,entities:after.entities.filter(e=>e.owner!==1)}
      sync(multiBefore);sync(multiAfter);await wait()
      if(bodies().length)throw Error('body on possible foreign resignation')
      const contact=before.entities.find(e=>e.owner===1&&e.type==='soldier')
      for(const owner of [0,1]){
        client.reset()
        const worker={...contact,owner,type:'villager'}
        const depot={id:9999,type:'settlement',owner,hp:500,maxHp:500,x:worker.x+3.6,z:worker.z,buildLeft:0}
        const start={...before,entities:[...after.entities,worker,depot]}
        sync(start);sync({...after,entities:[...after.entities,depot]});await wait()
        if(bodies().length)throw Error('staffed villager fell for owner '+owner)
      }
      client.reset()
      const foundation={id:9998,type:'barracks',owner:1,x:contact.x,z:contact.z,
        hp:10,maxHp:1500,buildLeft:99,buildTotal:100}
      sync(before);sync({...after,entities:[...after.entities,foundation]});await wait()
      if(bodies().length)throw Error('relocated enemy fell')
      return {count:nodes.length}
    },voyage(profile))
    assert.equal(result.count,2)
    assert.deepEqual(errors,[])
    console.log(profile,'verified own and visible enemy deaths, water/boarding guard, speed2, replay and resignation guards')
    await page.close()
  }
}finally{await browser.close()}
