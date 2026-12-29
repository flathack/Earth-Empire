import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/foundations'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const html=await (await page.request.get(origin)).text()
  await page.route(origin+'/__foundations',r=>r.fulfill({contentType:'text/html',body:
    '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">'+html.match(/<script type="importmap">.*?<\/script>/s)[0]+
    '<body style="margin:0;overflow:hidden"><canvas id="world"></canvas><canvas id="map" width="172" height="172" hidden></canvas>'}))
  await page.goto(origin+'/__foundations')
  console.log(browser.version(),await page.evaluate(async()=>{
    const {view}=await import('/view.js')
    const canvas=document.querySelector('#world')
    window.match=await view(canvas,document.querySelector('#map'))
    const gl=canvas.getContext('webgl2')
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  }))
  await page.mouse.move(640,400)
  let distance=38
  for(const [kind,x,z] of [['house',-56.281,10.107],['dock',-52.65,4.78]]){
    const game=createGame(2,{mapType:'generated',terrainKind:1,mapSize:2,seed:42})
    let fog=updateVision(game)
    for(const stage of ['preview','built']){
      if(stage==='built'){
        assert.equal(command(game,0,{type:'build',ids:[3],kind,x,z}),null)
        const building=game.entities.at(-1)
        for(let i=0;i<200&&building.buildLeft;i++){
          step(game)
          fog=updateVision(game,fog)
        }
        assert.equal(building.buildLeft,0)
      }
      const state=JSON.parse(JSON.stringify(playerView(game,0,fog[0])))
      await page.evaluate(({state,x,z,kind,stage})=>{
        match.reset()
        match.sync(state,[],[])
        match.center.set(x,0,z)
        match.playbackTime(state.tick,0)
        match.preview(stage==='preview'?kind:null,0)
      },{state,x,z,kind,stage})
      for(const [name,target] of [['near',kind==='dock'?18:13],['strategy',38]]){
        await page.locator('#world').dispatchEvent('wheel',{deltaY:Math.log(target/distance)*1000})
        distance=target
        await page.waitForTimeout(600)
        assert.deepEqual(errors,[])
        const result=await page.evaluate(async()=>{
          const frames=[]
          for(let i=0;i<=30;i++)frames.push(await new Promise(requestAnimationFrame))
          const hit=match.ground(640,400)
          return {x:hit.x,z:hit.z,fps:30000/(frames.at(-1)-frames[0])}
        })
        console.log(kind,stage,name,result)
        assert.ok(Math.hypot(result.x-x,result.z-z)<.001)
        await page.screenshot({path:dir+'/'+[kind,stage,name].join('-')+'.jpg',quality:88})
      }
    }
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
