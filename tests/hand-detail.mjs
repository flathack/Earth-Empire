import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

// Frame the actual forearm in its bind space, including the equipped tool.
// Keep the camera and lighting identical between revisions and both poses.
const dir='build/people/'+(process.argv[2]||'hands')
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
try{
  const page=await browser.newPage({viewport:{width:1500,height:950}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const html=await (await page.request.get(origin)).text()
  await page.route(origin+'/__hands',r=>r.fulfill({contentType:'text/html',body:
    '<!doctype html><meta charset="utf-8">'+html.match(/<script type="importmap">.*?<\/script>/s)[0]+'<body style="margin:0"></body>'}))
  await page.goto(origin+'/__hands')
  await page.evaluate(async()=>{
    const T=await import('three')
    const {person,detail,pose}=await import('/people.js')
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(innerWidth,innerHeight)
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.15
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    document.body.append(renderer.domElement)
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-.12,.12,.114,-.114,.01,2)
    scene.background=new T.Color(0x415153)
    const key=new T.DirectionalLight(0xffedda,3.2)
    key.position.set(-.42,.45,.6)
    key.castShadow=true
    key.shadow.mapSize.set(1024,1024)
    key.shadow.normalBias=.0004
    Object.assign(key.shadow.camera,{left:-.25,right:.25,top:.25,bottom:-.25,near:.01,far:1.75})
    scene.add(key,new T.HemisphereLight(0xf1f6ff,0xa69578,1.35))
    renderer.setScissorTest(true)
    for(const working of [false,true]){
      const root=person(false,0x4398cc,1)
      detail(root,4)
      pose(root,{id:1,type:'villager',resource:'wood',order:working?{type:'gather'}:null},940,false)
      const skin=root.getObjectByName('figure'),{bones,boneInverses}=skin.skeleton
      const joint=bones.findIndex(b=>b.parent.position.x>.1&&Math.abs(b.position.y+.296)<.001)
      if(joint<0)throw Error('Missing forearm')
      const geo=skin.geometry.clone(),index=[]
      for(let i=0;i<geo.index.count;i++){
        const v=geo.index.getX(i)
        if(geo.attributes.skinIndex.getX(v)===joint)index.push(v)
      }
      if(index.length<3000||index.length%3)throw Error('Invalid hand mesh')
      geo.setIndex(index)
      geo.applyMatrix4(boneInverses[joint])
      geo.translate(0,.333,0)
      const arm=new T.Mesh(geo,skin.material)
      arm.castShadow=arm.receiveShadow=true
      scene.add(arm)
      for(const [i,[x,y,z]] of [[-1,-.28,.45],[.8,-.4,.74],[-.2,-1,.16]].entries()){
        camera.position.set(x,y,z)
        camera.lookAt(0,0,0)
        renderer.setViewport(i*500,working?0:475,500,475)
        renderer.setScissor(i*500,working?0:475,500,475)
        renderer.render(scene,camera)
      }
      scene.remove(arm)
    }
    if(renderer.getContext().isContextLost())throw Error('Lost WebGL context')
  })
  await page.screenshot({path:dir+'/hands.png'})
  assert.deepEqual(errors,[])
}finally{await browser.close()}
