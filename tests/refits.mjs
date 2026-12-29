import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const out=process.env.REFIT_OUT||'build/refits/boats.jpg'
await mkdir(out.slice(0,out.lastIndexOf('/')),{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1500,height:650}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/refit-studio',route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#172428;color:#ead8b5;font:600 18px system-ui}#stage{display:block;width:1500px;height:580px}#labels{display:grid;grid-template-columns:repeat(5,1fr);text-align:center;padding:10px 0 12px}</style><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body><canvas id="stage"></canvas><div id="labels"><span>Stufe 0 · Grundboot</span><span>Stufe 1 · Bronzezeit</span><span>Stufe 2 · Imperialzeitalter</span><span>Stufe 3 · Atomzeitalter</span><span>Stufe 4 · Digitalzeitalter</span></div></body>'}))
  await page.goto(origin+'/refit-studio')
  const result=await page.evaluate(async()=>{
    const T=await import('three')
    const {fishingModel,fishingPose}=await import('/fishing.js')
    const canvas=document.getElementById('stage')
    const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,alpha:true})
    renderer.setSize(1500,580,false)
    renderer.setPixelRatio(1)
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.15
    const scene=new T.Scene()
    scene.background=new T.Color(0x36505b)
    scene.fog=new T.Fog(0x36505b,16,45)
    const sun=new T.DirectionalLight(0xffe6bd,3.2)
    sun.position.set(-5,10,8)
    sun.castShadow=true
    sun.shadow.mapSize.set(2048,2048)
    sun.shadow.normalBias=.012
    Object.assign(sun.shadow.camera,{left:-10,right:10,top:6,bottom:-6,near:1,far:40})
    scene.add(sun,new T.HemisphereLight(0xf1f6ff,0xa69578,1.45))
    const water=new T.Mesh(new T.PlaneGeometry(60,30),new T.MeshStandardMaterial({color:0x2d6570,roughness:.42,metalness:.08}))
    water.receiveShadow=true
    water.rotation.x=-Math.PI/2
    water.position.y=-.32
    scene.add(water)
    const team=0x4398cc
    for(let level=0;level<=4;level++){
      const model=fishingModel('boat',team,false,level)
      model.position.set((level-2)*2.72,0,0)
      model.rotation.y=Math.PI/2-.28
      fishingPose(model,{type:'boat',id:level+1},1.2+level*.37)
      scene.add(model)
    }
    const camera=new T.PerspectiveCamera(31,1500/580,.1,80)
    camera.position.set(0,3.55,13.4)
    camera.lookAt(0,.42,0)
    renderer.render(scene,camera)
    const data=canvas.toDataURL('image/jpeg',.9)
    return {bytes:data.length,image:data}
  })
  assert.deepEqual(errors,[])
  assert.ok(result.bytes>30000)
  await page.screenshot({path:out,type:'jpeg',quality:90})
  console.log({out,chromium:browser.version(),bytes:result.bytes})
}finally{await browser.close()}
