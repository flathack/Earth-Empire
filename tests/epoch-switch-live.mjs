import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

function snapshot(profile){
  const game=createGame(2,{profile,startEpoch:3,stock:'river'})
  const rows=[
    ['siege',-22,15],['house',-13,10],['granary',-15,10],['farm',-17,10],['wall',-12,12],['gate',-14,12],
    ['tower',-16,12],['temple',-18,12],['hospital',-20,12],['university',-22,12],
    ['town',-13,14],['archery',-16,14],['dock',-19,14],['babel',-22,14],['pharos',-24,14],
    ['boat',-12,8],['villager',-11,10],['soldier',-10,10,'spearman'],['priest',-9,10],
    ['prophet',-8,10],['soldier',-9,11,'cavalry-archer'],
  ]
  const ids=[]
  for(const [type,x,z,unit] of rows){
    const id=game.nextId++
    ids.push(id)
    game.entities.push({id,type,owner:0,x,z,hp:300,maxHp:300,...(unit?{unit}:{})})
  }
  const fog=updateVision(game)
  return {state:structuredClone(playerView(game,0,fog[0])),ids}
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    const page=await browser.newPage({viewport:{width:800,height:500}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.route('**/epoch-switch-voyage',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
      <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
      <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
    await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/epoch-switch-voyage')
    const result=await page.evaluate(async({state,ids})=>{
      const {Scene}=await import('three')
      const {view}=await import('/view.js')
      const {moraleZones}=await import('/morale.js')
      const original=Scene.prototype.onAfterRender
      let scene
      Scene.prototype.onAfterRender=function(renderer,s,camera){
        original?.call(this,renderer,s,camera)
        if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera)scene=s
      }
      const client=await view(document.querySelector('#world'),document.querySelector('#map'))
      const wait=()=>new Promise(requestAnimationFrame)
      const nodes=()=>scene.children.filter(n=>ids.includes(n.userData.id))
      const sync=next=>client.sync(next,ids,moraleZones(next.entities,next.settings.moraleMode))
      const waitPreload=async min=>{
        const start=performance.now()
        // SwiftShader on shared CI runners can take over 12 s for the first batch.
        while(performance.now()-start<30000){
          await wait()
          const status=client.preloadState()
          if(status.queued===0&&status.done>=min)return status
          if(status.failed)throw Error('preload failed')
        }
        return client.preloadState()
      }
      sync(state);await wait()
      if(!scene||nodes().length!==ids.length)throw Error('initial scene incomplete')
      const first=await waitPreload(20)
      if(first.failed||first.done<20)throw Error('initial preload did not complete '+JSON.stringify(first))
      const log=[]
      client.preview('siege',0)
      for(const [epoch,style] of [[6,1],[7,2],[9,3],[12,4],[14,5]]){
        const next=structuredClone(state)
        next.players[0].epoch=epoch
        const beforeDone=client.preloadState().done
        sync(next)
        // Sync must replace every node synchronously, before the next frame paints.
        if(nodes().length!==ids.length||!nodes().every(node=>node.userData.epoch===epoch))
          throw Error('missing or stale node immediately after sync at epoch '+epoch)
        await wait()
        if(nodes().length!==ids.length||!nodes().every(node=>node.userData.epoch===epoch))
          throw Error('missing node after painting epoch '+epoch)
        const hall=nodes().find(node=>node.userData.type==='siege')
        const sample=scene.children.find(n=>n.userData.previewStyle===style&&n.userData.workshopStyle===style)
        if(hall.userData.workshopStyle!==style||!sample)throw Error('wrong workshop or preview at '+epoch)
        const stateNow=client.preloadState()
        const minimum=beforeDone+(epoch===7||epoch===12?1:20)
        const nextPreload=epoch<14?await waitPreload(minimum):stateNow
        if(nextPreload.failed)throw Error('preload failed at '+epoch)
        if(epoch<14&&nextPreload.done<minimum)throw Error('next epoch was not preloaded at '+epoch+' '+JSON.stringify(nextPreload))
        log.push({epoch,done:nextPreload.done})
      }
      return {log,preload:client.preloadState()}
    },snapshot(profile))
    // Verify that node replacement itself is synchronous: the dedicated live
    // scene assertion below inspects the scene right after sync, before RAF.
    assert.equal(result.log.length,5)
    assert.equal(result.preload.failed,0)
    assert.deepEqual(errors,[])
    console.log(profile,'verified synchronous epoch replacement and idle preload through epochs 3→6→7→9→12→14')
    await page.close()
  }
}finally{await browser.close()}
