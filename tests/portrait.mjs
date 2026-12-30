import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='build/people/'+(process.argv[2]||'detail')
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const angle=process.env.PEOPLE_ANGLE
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:angle?['--use-angle='+angle]:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
try{
  const page=await browser.newPage({viewport:{width:1500,height:950}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const html=await (await page.request.get(origin)).text()
  await page.route(origin+'/__portrait',r=>r.fulfill({contentType:'text/html',body:
    '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">'+html.match(/<script type="importmap">.*?<\/script>/s)[0]+'<body style="margin:0"></body>'}))
  await page.goto(origin+'/__portrait')
  await page.evaluate(async()=>{
    const T=await import('three')
    const {person,pose,detail}=await import('/people.js')
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,innerWidth/innerHeight,.01,100)
    const renderer=new T.WebGLRenderer({antialias:true})
    renderer.setSize(innerWidth,innerHeight)
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.15
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    document.body.append(renderer.domElement)
    scene.background=new T.Color(0x53625c)
    const key=new T.DirectionalLight(0xffe6bd,3.2)
    key.position.set(-4,5,3)
    key.castShadow=true
    key.shadow.mapSize.set(2048,2048)
    key.shadow.normalBias=.004
    Object.assign(key.shadow.camera,{left:-2,right:2,top:2,bottom:-2,near:.1,far:14})
    scene.add(key,new T.HemisphereLight(0xf1f6ff,0xa69578,1.45))
    const ground=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({color:0x797158}))
    ground.receiveShadow=true
    ground.rotation.x=-Math.PI/2
    scene.add(ground)
    const actors=[person(false,0x4398cc,1),person(false,0x4398cc,2),person(true,0x4398cc,3)]
    scene.add(...actors)
    window.inspectPose=(tag)=>{
      const close=tag==='faces'
      const walking=tag==='walk'
      actors.forEach((root,i)=>{
        root.position.x=(i-1)*(close?.51:1.04)
        root.rotation.y=(1-i)*.46
        detail(root,4)
        pose(root,{id:i+1,type:i===2?'soldier':'villager',resource:'wood',order:tag==='work'?{type:i===2?'attack':i?'build':'gather'}:null},tag==='work'&&i!==2?940:1220,walking)
      })
      camera.position.set(0,close?1.57:1.37,close?1.48:3.98)
      camera.lookAt(0,close?1.42:1.08,0)
      renderer.render(scene,camera)
    }
    window.expression=ms=>{
      const actor=actors[1]
      scene.remove(actors[0],actors[2])
      actor.position.set(0,0,0)
      detail(actor,1)
      pose(actor,{id:0,type:'villager'},ms,false)
      camera.position.set(0,1.56,.54)
      camera.lookAt(0,1.55,0)
      renderer.render(scene,camera)
    }
    const line=[1,1,6,6,2,2].map((h,i)=>person(false,0x4398cc,[1,3,2,4,0,5][i],'spear','villager',h===2?7:4,h))
    const coats=[3,18,16,17,23,28].map((h,i)=>person(false,0x4398cc,[1,3,2,4,0,5][i],'spear','villager',[4,5,6,7,8,7][i],h))
    const groups={lineup:line,coats}
    for(const [name,rows] of Object.entries({
      wraps:[[7,6],[30,7],[29,5],[19,8],[22,7],[20,4]],
      folds:[[9,4],[37,4],[21,3],[31,4],[24,4],[36,4]],
      wool:[[4,4],[8,6],[11,6],[25,6],[27,5],[33,6]],
      tunics:[[34,4],[35,5],[5,4],[10,6],[12,4],[15,4]],
      belts:[[32,4],[13,6],[26,6],[43,8],[14,8],[38,7]],
      sashes:[[39,7],[40,8],[41,6],[44,8],[42,7],[8,6]]
    }))groups[name]=rows.map(([h,age],i)=>person(false,0x4398cc,[4,1,3,2,0,5][i],'spear','villager',age,h))
    const slope=x=>x*.18
    window.lineup=({hill,woven})=>{
      renderer.setSize(innerWidth,innerHeight)
      camera.aspect=innerWidth/innerHeight
      camera.updateProjectionMatrix()
      scene.remove(...actors)
      const models=groups[woven]
      scene.remove(...Object.values(groups).flat())
      scene.add(...models)
      ground.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(hill?-.18:0,1,0).normalize())
      models.forEach((root,i)=>{
        const x=(i-2.5)*.665
        root.position.set(x,hill?slope(x):0,0)
        root.rotation.y=hill?1.18:(2.5-i)*.145
        detail(root,4)
        pose(root,{id:i,type:'villager'},1430,hill,hill?slope:undefined)
      })
      camera.position.set(0,1.31,hill?4.8:4.08)
      camera.lookAt(0,.945,0)
      renderer.render(scene,camera)
    }
  })
  for(const name of ['faces','standing','work','walk']){
    await page.evaluate(tag=>window.inspectPose(tag),name)
    await page.screenshot({path:dir+'/'+name+'.png'})
    assert.deepEqual(errors,[])
  }
  for(const ms of [0,36,80,400]){
    await page.evaluate(t=>window.expression(t),ms)
    await page.screenshot({path:dir+'/eye-'+ms+'.png'})
    assert.deepEqual(errors,[])
  }
  await page.setViewportSize({width:1920,height:1080})
  for(const woven of ['lineup','coats','wraps','folds','wool','tunics','belts','sashes'])for(const hill of [false,true]){
    await page.evaluate(options=>window.lineup(options),{hill,woven})
    await page.screenshot({path:dir+'/'+(hill?(woven==='lineup'?'hill':woven+'-hill'):woven)+'.png'})
    assert.deepEqual(errors,[])
  }
}finally{await browser.close()}
