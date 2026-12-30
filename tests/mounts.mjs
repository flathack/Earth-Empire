import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const out=process.env.MOUNT_OUT||'build/mounts/archers.jpg'
await mkdir(out.slice(0,out.lastIndexOf('/')),{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1400,height:650}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/mount-studio',route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#172428;color:#ead8b5;font:600 18px system-ui}#stage{display:block;width:1400px;height:590px}#labels{position:relative;height:40px}#labels span{position:absolute;top:12px;transform:translateX(-50%);white-space:nowrap}</style><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body><canvas id="stage"></canvas><div id="labels"></div></body>'}))
  await page.goto(origin+'/mount-studio')
  const result=await page.evaluate(async()=>{
    const T=await import('three')
    const {models,colors}=await import('/models.js')
    const {detail,pose}=await import('/people.js')
    const canvas=document.getElementById('stage')
    const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,alpha:true})
    renderer.setSize(1400,590,false)
    renderer.setPixelRatio(1)
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.15
    const scene=new T.Scene()
    scene.background=new T.Color(0x3a4a45)
    const sun=new T.DirectionalLight(0xffe6bd,3.2)
    sun.position.set(-6,12,9)
    sun.castShadow=true
    sun.shadow.mapSize.set(2048,2048)
    sun.shadow.normalBias=.012
    Object.assign(sun.shadow.camera,{left:-9,right:9,top:6,bottom:-6,near:1,far:35})
    scene.add(sun,new T.HemisphereLight(0xf1f6ff,0xa69578,1.45))
    const ground=new T.Mesh(new T.PlaneGeometry(30,20),new T.MeshStandardMaterial({color:0x7d7c5d,roughness:.95}))
    ground.receiveShadow=true
    ground.rotation.x=-Math.PI/2
    scene.add(ground)
    const factory=await models()
    const units=[['chariot-archer','Streitwagen'],['cavalry-archer','Kavallerie'],['elephant-archer','Elefant']]
    const placed=[]
    for(const [i,[unit,label]] of units.entries()){
      const node=factory({type:'soldier',owner:0,unit,id:i+1},'bow')
      const x=(i-1)*2.35
      node.position.set(x,0,0)
      node.rotation.y=-.35
      scene.add(node)
      detail(node,4)
      pose(node,{id:i+1,type:'soldier',order:null},700,true)
      placed.push({label,x})
    }
    const camera=new T.PerspectiveCamera(30,1400/590,.1,60)
    camera.position.set(0,3.8,12.8)
    camera.lookAt(0,1.15,0)
    const {finishesReady}=await import('/mount-finishes.js')
    if(await finishesReady()!==4)throw Error('Missing mount finishes')
    const sets=new Map()
    scene.traverse(({material:m})=>{
      if(!['coat','hide','wood','leather'].includes(m?.name))return
      const maps=[m.map,m.roughnessMap,m.normalMap]
      if(maps.some(t=>t?.image.width!==256||t.image.height!==256||t.colorSpace!==T.NoColorSpace))
        throw Error('Invalid linear texture for '+m.name)
      if(sets.has(m.name)&&maps.some((map,i)=>sets.get(m.name)[i]!==map))
        throw Error('Unshared texture for '+m.name)
      sets.set(m.name,maps)
    })
    if(new Set([...sets.values()].flat()).size!==12)throw Error('Expected four distinct sets')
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
