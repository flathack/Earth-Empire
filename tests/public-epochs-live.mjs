import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

const kinds=['temple','hospital','university']
function snapshot(profile){
  const game=createGame(2,{profile,startEpoch:3,stock:'river'})
  const buildings=[['temple',0,-13,10],['hospital',0,-15,10.5],['university',0,-17,10.5],
    ['temple',1,-12.5,8.2],['hospital',1,-14,8.2],['university',1,-15.5,8.2]]
  const ids=[],foreign=[]
  for(const [type,owner,x,z] of buildings){
    const id=game.nextId++
    ids.push(id)
    if(owner===1)foreign.push(id)
    game.entities.push({id,type,owner,x,z,hp:450,maxHp:450})
  }
  let fog
  const transitions=[]
  for(let epoch=3;epoch<=(profile==='EE'?14:15);epoch++){
    game.players[0].epoch=game.players[1].epoch=epoch
    fog=updateVision(game,fog)
    const state=structuredClone(playerView(game,0,fog[0]))
    assert.equal(state.players[1],null)
    for(const entity of state.entities.filter(e=>foreign.includes(e.id)))assert.equal(entity.epoch,undefined)
    transitions.push(state)
  }
  return {ids,foreign,transitions}
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    const page=await browser.newPage({viewport:{width:800,height:500}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.route('**/public-epoch-voyage',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/public-epoch-voyage')
    const result=await page.evaluate(async({ids,foreign,kinds,transitions})=>{
      const before=transitions[0],after=transitions.find(state=>state.players[0].epoch===12)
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
      if(initial.length!==6||!initial.every(n=>n.userData.epoch===3))throw Error('initial public buildings missing')
      const counts=new Map(initial.map(n=>[n.userData.id,verts(n)]))
      client.preview('university',0)
      document.querySelector('#world').dispatchEvent(new PointerEvent('pointermove',{clientX:innerWidth/2,clientY:innerHeight/2}))
      await wait()
      const ghosts=()=>scene.children.filter(n=>n.visible&&n.userData.previewStyle!==undefined)
      if(ghosts().length!==1||ghosts()[0].userData.previewStyle!==0)throw Error('missing early public preview')
      sync(after);await wait()
      if(ghosts().length!==1||ghosts()[0].userData.previewStyle!==3)throw Error('stale public preview')
      for(const kind of kinds){
        client.preview(kind,0)
        await wait()
        if(ghosts().length!==1||ghosts()[0].userData.previewStyle!==3)throw Error('cached preview not modern for '+kind)
      }
      const changed=nodes()
      if(changed.length!==6)throw Error('changed public buildings missing')
      let own=0,kept=0
      for(const node of changed){
        if(foreign.includes(node.userData.id)){
          if(node.userData.epoch!==3||verts(node)!==counts.get(node.userData.id))throw Error('foreign building used secret epoch')
          kept++
        }else{
          if(node.userData.epoch!==12||verts(node)===counts.get(node.userData.id))throw Error('own building did not switch style')
          if(!node.children.at(-1).visible)throw Error('selection lost')
          own++
        }
      }
      // Rewind with the modern ghost still cached, then advance one age
      // at a time. Compare all seven batches, including the roof and banner.
      const {universityModel}=await import('/university.js')
      const styles=[3,6,9,12].map(epoch=>universityModel(0x4398cc,epoch))
      function checkModel(node,style,context){
        const parts=node.children.filter(part=>part.userData.phase!==undefined)
        const expected=styles[style].children
        if(parts.length!==expected.length||parts.some((part,i)=>
          part.geometry!==expected[i].geometry||part.userData.phase!==expected[i].userData.phase))
          throw Error('wrong university geometry or construction phase: '+context)
      }
      client.preview('university',0)
      for(const state of transitions){
        const epoch=state.players[0].epoch
        const style=epoch<6?0:epoch<9?1:epoch<12?2:3
        sync(state);await wait()
        const halls=nodes().filter(n=>n.userData.type==='university')
        if(halls.length!==2||ghosts().length!==1)throw Error('missing university at '+epoch)
        for(const hall of halls){
          const hidden=foreign.includes(hall.userData.id)
          checkModel(hall,hidden?0:style,epoch+' owner '+hall.userData.owner)
          const entity=state.entities.find(e=>e.id===hall.userData.id)
          if(hall.position.x!==entity.x||hall.position.z!==entity.z)throw Error('university moved at '+epoch)
          if(!hidden&&!hall.children.at(-1).visible)throw Error('university selection lost at '+epoch)
        }
        checkModel(ghosts()[0],style,'preview '+epoch)
      }
      return {own,kept}
    },{...snapshot(profile),kinds})
    assert.deepEqual(result,{own:3,kept:3})
    assert.deepEqual(errors,[])
    console.log(profile,'verified temple, hospital and university epoch switches, preview and foreign privacy, university III–'+(profile==='EE'?'XIV':'XV'))
    await page.close()
  }
}finally{await browser.close()}
