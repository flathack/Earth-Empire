import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const out=process.env.BODY_OUT||'build/bodies/figures.jpg'
await mkdir(out.slice(0,out.lastIndexOf('/')),{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1400,height:620}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/body-studio',route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#172428;color:#ead8b5;font:600 18px system-ui}#stage{display:block;width:1400px;height:560px}#labels{position:relative;height:40px}#labels span{position:absolute;top:12px;transform:translateX(-50%);white-space:nowrap}</style><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body><canvas id="stage"></canvas><div id="labels"></div></body>'}))
  await page.goto(origin+'/body-studio')
  const result=await page.evaluate(async()=>{
    const T=await import('three')
    const {person,detail,pose}=await import('/people.js')
    const {bodies}=await import('/bodies.js')
    const canvas=document.getElementById('stage')
    const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,alpha:true})
    renderer.setSize(1400,560,false)
    renderer.setPixelRatio(1)
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.15
    const scene=new T.Scene()
    scene.background=new T.Color(0x3a4a45)
    const sun=new T.DirectionalLight(0xffe6bd,3.2)
    sun.position.set(-5,10,8)
    sun.castShadow=true
    sun.shadow.mapSize.set(2048,2048)
    sun.shadow.normalBias=.012
    Object.assign(sun.shadow.camera,{left:-8,right:8,top:5,bottom:-5,near:1,far:30})
    scene.add(sun,new T.HemisphereLight(0xf1f6ff,0xa69578,1.45))
    const ground=new T.Mesh(new T.PlaneGeometry(30,20),new T.MeshStandardMaterial({color:0x7d7c5d,roughness:.95}))
    ground.receiveShadow=true
    ground.rotation.x=-Math.PI/2
    scene.add(ground)
    const stages=[['Stehend',null],['0,12 s',120],['0,30 s',300],['0,55 s',550],['Nach 2 s',2000]]
    const placed=[]
    for(const [i,[label,age]] of stages.entries()){
      const soldier=i%2===0
      const node=person(soldier,0x4398cc,i+1,soldier?'spear':'',soldier?'phalanx':'')
      detail(node,4)
      pose(node,{id:i+1,type:soldier?'soldier':'villager',order:null},0,false)
      const x=(i-2)*1.45
      node.position.set(x,0,0)
      node.rotation.y=(i-2)*.12
      scene.add(node)
      if(age!==null){
        const layer=bodies(scene)
        layer.add(node)
        layer.update(0)
        layer.update(age)
      }
      placed.push({label,x})
    }
    const camera=new T.PerspectiveCamera(30,1400/560,.1,50)
    camera.position.set(0,3.2,10.5)
    camera.lookAt(0,.65,0)
    renderer.render(scene,camera)
    camera.updateMatrixWorld()
    const labels=document.getElementById('labels')
    for(const {label,x} of placed){
      const point=new T.Vector3(x,0,0).project(camera)
      const span=document.createElement('span')
      span.textContent=label
      span.style.left=(point.x*.5+.5)*1400+'px'
      labels.append(span)
    }
    return {bytes:canvas.toDataURL('image/jpeg',.9).length}
  })
  assert.deepEqual(errors,[])
  assert.ok(result.bytes>25000)
  await page.screenshot({path:out,type:'jpeg',quality:90})
  console.log({out,chromium:browser.version(),bytes:result.bytes})
}finally{await browser.close()}
