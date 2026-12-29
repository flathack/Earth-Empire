import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const out=process.env.RUIN_OUT||'build/ruins/sites.jpg'
await mkdir(out.slice(0,out.lastIndexOf('/')),{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1500,height:640}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/ruin-studio',route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#172428;color:#ead8b5;font:600 18px system-ui}#stage{display:block;width:1500px;height:570px}#labels{position:relative;height:40px}#labels span{position:absolute;top:12px;transform:translateX(-50%);white-space:nowrap}</style><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body><canvas id="stage"></canvas><div id="labels"></div></body>'}))
  await page.goto(origin+'/ruin-studio')
  const result=await page.evaluate(async()=>{
    const T=await import('three')
    const {ruinModel}=await import('/ruins.js')
    const canvas=document.getElementById('stage')
    const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,alpha:true})
    renderer.setSize(1500,570,false)
    renderer.setPixelRatio(1)
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.15
    const scene=new T.Scene()
    scene.background=new T.Color(0x334a52)
    scene.fog=new T.Fog(0x334a52,24,55)
    const sun=new T.DirectionalLight(0xffe6bd,3.2)
    sun.position.set(-8,13,10)
    sun.castShadow=true
    sun.shadow.mapSize.set(2048,2048)
    sun.shadow.normalBias=.012
    Object.assign(sun.shadow.camera,{left:-15,right:15,top:10,bottom:-10,near:1,far:50})
    scene.add(sun,new T.HemisphereLight(0xf1f6ff,0xa69578,1.45))
    const ground=new T.Mesh(new T.PlaneGeometry(60,40),new T.MeshStandardMaterial({color:0x85805f,roughness:.95}))
    ground.receiveShadow=true
    ground.rotation.x=-Math.PI/2
    scene.add(ground)
    const sites=[['babel',-10,'Weltwunder'],['house',-3.5,'Wohnhaus'],['farm',-.5,'Feld'],
      ['tower',2,'Wachturm'],['wall',4.3,'Mauer'],['dock',7.4,'Hafen']]
    for(const [type,x] of sites){
      const model=ruinModel(type)
      model.position.set(x,0,0)
      model.rotation.y=.35
      scene.add(model)
    }
    const camera=new T.PerspectiveCamera(28,1500/570,.1,100)
    camera.position.set(0,6.2,20.5)
    camera.lookAt(0,.35,0)
    renderer.render(scene,camera)
    camera.updateMatrixWorld()
    const labels=document.getElementById('labels')
    for(const [type,x,text] of sites){
      const point=new T.Vector3(x,0,0).project(camera)
      const label=document.createElement('span')
      label.textContent=text
      label.style.left=(point.x*.5+.5)*1500+'px'
      labels.append(label)
    }
    return {bytes:canvas.toDataURL('image/jpeg',.9).length}
  })
  assert.deepEqual(errors,[])
  assert.ok(result.bytes>30000)
  await page.screenshot({path:out,type:'jpeg',quality:90})
  console.log({out,chromium:browser.version(),bytes:result.bytes})
}finally{await browser.close()}
