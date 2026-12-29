// Reproducible #85 acceptance measurements: three epoch scenes in the same
// light/camera plus memory and texture inventory of large mixed armies.
// Usage: EARTH_URL=http://127.0.0.1:8080 node tools/measure-epochs.mjs
// Optional: EPOCH_ANGLE=swiftshader selects software WebGL for reproducibility.
import {chromium} from 'playwright'
import {mkdir,writeFile,rm} from 'node:fs/promises'
import {resolve} from 'node:path'
import {browserMemory} from './browser-memory.mjs'
import assert from 'node:assert/strict'

const origin=new URL(process.env.EARTH_URL||'http://127.0.0.1:8080').origin
const directory=resolve('build/epochs')
const angle=process.env.EPOCH_ANGLE||'gl'
const args=angle==='swiftshader'
  ?['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']
  :['--use-angle='+angle,'--enable-precise-memory-info']
await mkdir(directory,{recursive:true})
await rm(resolve(directory,'report.json'),{force:true})
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),
  args,
})
let report={}
try{
  const page=await browser.newPage({viewport:{width:1300,height:1800},deviceScaleFactor:1})
  page.setDefaultTimeout(180000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  const index=await page.request.get(origin+'/')
  assert.ok(index.ok(),'start the local server first')
  const imports=(await index.text()).match(/<script type="importmap">.*?<\/script>/s)?.[0]
  assert.ok(imports,'missing import map')
  await page.route(origin+'/epoch-measure',route=>route.fulfill({
    contentType:'text/html',
    body:'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">'+imports+
      '<style>html,body{margin:0;background:#172428;overflow:hidden}canvas{display:block}#army{position:fixed;left:0;top:0;z-index:5}</style>'+
      '<body><canvas id="sheet" width="1000" height="1770"></canvas></body>',
  }))
  await page.goto(origin+'/epoch-measure')
  const setup=await page.evaluate(async()=>{
    const T=await import('three')
    const {models}=await import('/models.js')
    const {pose,detail}=await import('/people.js')
    const {fishingModel,dockPose}=await import('/fishing.js')
    const {releaseRig}=await import('/rig.js')
    const model=await models()
    const team=0x4398cc
    const ground=(scene)=>{
      const floor=new T.Mesh(new T.PlaneGeometry(220,220),new T.MeshStandardMaterial({color:0x8c8866,roughness:.96}))
      floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor)
    }
    const lighting=(scene,size=24)=>{
      scene.background=new T.Color(0xdce6e6)
      scene.fog=new T.FogExp2(0xdce6e6,.009)
      const sun=new T.DirectionalLight(0xffe6bd,3.2)
      sun.position.set(-18,30,16);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
      Object.assign(sun.shadow.camera,{left:-size,right:size,top:size,bottom:-size*.8,near:1,far:120})
      sun.shadow.normalBias=.035;sun.shadow.bias=-.0002
      scene.add(sun,new T.HemisphereLight(0xf1f6ff,0xa69578,1.45))
      return sun
    }
    const buildingLayout=[
      ['town',-5.2,-4.8,.25],['temple',.8,-5.2,0],['university',5.8,-5,0],
      ['wall',-7.6,-.4,-.08],['gate',-5.6,-.2,0],['tower',-3.6,0,0],
      ['house',.7,.2,.25,1],['granary',3.2,.1,0],['barracks',6.6,.2,0],
      ['farm',-5.8,4.4,.1],['hospital',-1.2,4.5,0],['house',3.8,4.4,-.2,2],
    ]
    const unitsByEpoch={
      3:[['villager','','villager'],['spearman','spear','spearman'],['bowman','bow','bowman'],['priest','spear','priest'],
        ['villager','','villager'],['spearman','spear','spearman'],['bowman','bow','bowman'],['priest','spear','priest']],
      9:[['villager','','villager'],['musketeer','musket','musketeer'],['arquebus','musket','arquebus'],['priest','spear','priest'],
        ['villager','','villager'],['grenadier','musket','grenadier'],['hand-cannon','cannon','hand-cannon'],['prophet','spear','prophet']],
      12:[['villager','','villager'],['sentinel','laser','sentinel'],['marine','rifle','marine'],['priest','spear','priest'],
        ['villager','','villager'],['stinger','launcher','stinger'],['heavy-mortar','mortar','heavy-mortar'],['prophet','spear','prophet']],
    }
    function addBuilding(group,kind,x,z,rot,epoch,id){
      let node
      if(kind==='dock'){
        node=fishingModel('dock',team,false,0,epoch);dockPose(node,4.5,1)
      }else{
        node=model({type:kind,owner:0,id:id??1},undefined,epoch)
      }
      node.position.set(x,0,z);node.rotation.y=rot||0
      node.traverse(part=>{if(part.isMesh)part.frustumCulled=false})
      group.add(node)
      return node
    }
    function addFigure(group,spec,id,x,z,epoch,rot=0,order=null){
      const [typeOrUnit,gear,unit]=spec
      const type=unit==='villager'?'villager':unit==='priest'||unit==='prophet'?unit:'soldier'
      const e={id,type,owner:0,unit}
      const node=model(e,type==='soldier'?gear:undefined,epoch)
      pose(node,{id,type,order},id*317,!!order)
      node.position.set(x,0,z);node.rotation.y=rot
      node.traverse(part=>{if(part.isMesh)part.frustumCulled=false})
      group.add(node)
      return node
    }
    const sheet=document.getElementById('sheet'),ctx=sheet.getContext('2d')
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    renderer.setPixelRatio(1);renderer.setSize(1000,560,false)
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15
    const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
    const device=debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
    const scenes=[]
    const camera=new T.PerspectiveCamera(42,1000/560,.1,180)
    camera.position.set(13.5,10.5,17.5);camera.lookAt(0,1.5,-.2)
    ctx.fillStyle='#172428';ctx.fillRect(0,0,sheet.width,sheet.height)
    const rows=[
      [3,'FRÜH · EPOCHE 3'],
      [9,'INDUSTRIE · EPOCHE 9'],
      [12,'FUTURISTISCH · EPOCHE 12'],
    ]
    for(const [index,[epoch,label]] of rows.entries()){
      const scene=new T.Scene();lighting(scene,26);ground(scene)
      const group=new T.Group();scene.add(group)
      buildingLayout.forEach(([kind,x,z,rot,id])=>addBuilding(group,kind,x,z,rot,epoch,id))
      unitsByEpoch[epoch].forEach((spec,i)=>addFigure(group,spec,i+1,-5.6+i*1.6,6.25,epoch,-.3+(i%3)*.25))
      renderer.render(scene,camera)
      const y=index*590
      ctx.fillStyle='#172428';ctx.fillRect(0,y,sheet.width,30)
      ctx.font='600 18px system-ui';ctx.fillStyle='#ead8b5';ctx.textAlign='left'
      ctx.fillText(label+' — gleiches Licht, gleiche Kamera, Team Blau',22,y+21)
      ctx.drawImage(renderer.domElement,0,y+30,1000,560)
      scenes.push({epoch,label,render:{...renderer.info.render},memory:{...renderer.info.memory}})
      scene.remove(group)
    }
    renderer.dispose();renderer.forceContextLoss()
    // Large mixed-army measurement. A fresh renderer per case resets uploaded
    // GPU resources; shared model/template caches remain warm like in a match.
    function texturesOf(scene){
      const geos=new Map(),mats=new Set(),materialTextures=new Map(),boneTextures=new Map()
      const materialResolutions={},boneResolutions={}
      let meshes=0,vertices=0,triangles=0
      scene.traverseVisible(node=>{
        if(!node.isMesh)return
        meshes++
        geos.set(node.geometry.uuid,node.geometry)
        const list=Array.isArray(node.material)?node.material:[node.material]
        for(const material of list){
          mats.add(material)
          for(const key of ['map','normalMap','roughnessMap','bumpMap']){
            const texture=material?.[key]
            if(texture?.isTexture)materialTextures.set(texture.uuid,texture)
          }
        }
        if(node.isSkinnedMesh&&node.skeleton?.boneTexture)
          boneTextures.set(node.skeleton.boneTexture.uuid,node.skeleton.boneTexture)
        const p=node.geometry.attributes.position
        if(p){vertices+=p.count;triangles+=node.geometry.index?node.geometry.index.count/3:p.count/3}
      })
      const summarize=textures=>{
        let bytes=0,mipBytes=0,maxWidth=0,maxHeight=0
        const resolutions={}
        for(const texture of textures.values()){
          const img=texture.image
          const w=texture.source?.data?.width??img?.width??0,h=texture.source?.data?.height??img?.height??0
          if(!w||!h)continue
          resolutions[w+'x'+h]=(resolutions[w+'x'+h]??0)+1
          bytes+=w*h*4;mipBytes+=Math.round(w*h*4*4/3)
          maxWidth=Math.max(maxWidth,w);maxHeight=Math.max(maxHeight,h)
        }
        return {resolutions,bytes,mipBytes,maxWidth,maxHeight}
      }
      const material=summarize(materialTextures),bones=summarize(boneTextures)
      let geometryBytes=0
      for(const geometry of geos.values()){
        for(const attr of Object.values(geometry.attributes))if(attr.array)geometryBytes+=attr.array.byteLength
        if(geometry.index?.array)geometryBytes+=geometry.index.array.byteLength
      }
      return {meshes,vertices,triangles,geometries:geos.size,materials:mats.size,
        textures:materialTextures.size+boneTextures.size,
        materialTextures:materialTextures.size,skeletonTextures:boneTextures.size,
        materialResolutions:material.resolutions,skeletonResolutions:bones.resolutions,
        maxTexture:[Math.max(material.maxWidth,bones.maxWidth),Math.max(material.maxHeight,bones.maxHeight)],
        textureRGBABytes:material.bytes+bones.bytes,textureMipBytes:material.mipBytes+bones.mipBytes,
        materialBytes:material.bytes,skeletonBytes:bones.bytes,geometryBytes}
    }
    const unitSets={
      3:[['villager','','villager'],['spearman','spear','spearman'],['bowman','bow','bowman'],['priest','spear','priest'],['clubman','club','clubman'],['maceman','mace','maceman']],
      6:[['villager','','villager'],['pikeman','pike','pikeman'],['crossbow','crossbow','crossbow'],['longbow','bow','longbow'],['priest','spear','priest'],['musketeer','musket','musketeer']],
      9:[['villager','','villager'],['musketeer','musket','musketeer'],['grenadier','musket','grenadier'],['trench-mortar','mortar','trench-mortar'],['priest','spear','priest'],['arquebus','musket','arquebus']],
      12:[['villager','','villager'],['sentinel','laser','sentinel'],['marine','rifle','marine'],['stinger','launcher','stinger'],['heavy-mortar','mortar','heavy-mortar'],['priest','spear','priest']],
    }
    window.epochCase=async({name,epochs,figures,buildings=8})=>{
      const canvas=document.createElement('canvas');canvas.id='army'
      document.body.appendChild(canvas)
      const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
      renderer.setPixelRatio(1);renderer.setSize(1280,720,false)
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
      renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15
      const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
      const device=debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
      const scene=new T.Scene();lighting(scene,34);ground(scene)
      const group=new T.Group();scene.add(group)
      const cols=Math.min(20,Math.max(1,Math.ceil(Math.sqrt(figures*1.3))))
      const rows=Math.ceil(figures/cols)
      const spacing=1.35
      for(let i=0;i<figures;i++){
        const epoch=epochs[i%epochs.length],set=unitSets[epoch]
        const spec=set[(i+Math.floor(i/epochs.length))%set.length]
        const c=i%cols,r=Math.floor(i/cols)
        const x=(c-(cols-1)/2)*spacing,z=(r-(rows-1)/2)*spacing+1.5
        addFigure(group,spec,i+1,x,z,epoch,.15+(i%5-2)*.25,{type:i%4===0?'attack':i%7===0?'gather':null})
      }
      const back=-rows*spacing*.5-2
      for(let i=0;i<buildings;i++){
        const kind=['town','temple','university','granary','house','barracks','wall','tower'][i%8]
        const epoch=epochs[i%epochs.length]
        addBuilding(group,kind,(i-(buildings-1)/2)*5.2,back-1.5,0,epoch,i%3+1)
      }
      const camera=new T.PerspectiveCamera(42,1280/720,.1,400)
      const reach=Math.max(26,rows*spacing*1.05+10)
      camera.position.set(reach*.58,reach*.46,reach)
      camera.lookAt(0,1.1,0)
      renderer.render(scene,camera)
      gl.finish()
      const stats=texturesOf(scene)
      window.currentCase={renderer,scene,camera,canvas}
      return {name,figures,buildings,epochs,renderer:device,three:T.REVISION,
        render:{...renderer.info.render},memory:{...renderer.info.memory},
        unique:stats,heap:performance.memory?{used:performance.memory.usedJSHeapSize,total:performance.memory.totalJSHeapSize}:null}
    }
    window.finishCase=()=>{
      const current=window.currentCase
      if(!current)return
      current.renderer.dispose();current.renderer.forceContextLoss()
      current.canvas.remove();window.currentCase=null
    }
    return {device,three:T.REVISION,scenes}
  })
  assert.deepEqual(errors,[])
  await page.locator('#sheet').screenshot({path:resolve(directory,'scenes.jpg'),type:'jpeg',quality:90})
  await page.evaluate(()=>{document.getElementById('sheet').style.display='none'})
  report={meta:{date:new Date().toISOString(),chromium:browser.version(),angle,
    renderer:setup.device,three:setup.three,viewport:[1000,560],
    note:'Texture bytes are raw RGBA8 estimates incl. 4/3 mip estimate; browser RSS includes Chromium processes; no driver VRAM readback.'},
    scenes:setup.scenes,cases:[]}
  const cases=[
    {name:'frueh-200',epochs:[3],figures:200},
    {name:'industrie-200',epochs:[9],figures:200},
    {name:'futur-200',epochs:[12],figures:200},
    {name:'gemischt-400',epochs:[3,6,9,12],figures:400},
  ]
  for(const item of cases){
    const stats=await page.evaluate(item=>window.epochCase(item),item)
    await page.waitForTimeout(150)
    const memory=await browserMemory()
    if(item.name==='gemischt-400')await page.locator('#army').screenshot({path:resolve(directory,'army.jpg'),type:'jpeg',quality:90})
    await page.evaluate(()=>window.finishCase())
    assert.deepEqual(errors,[])
    report.cases.push({...stats,rss:memory})
    console.log(item.name,JSON.stringify({render:stats.render,memory:stats.memory,unique:stats.unique,heap:stats.heap,rss:memory}))
  }
  assert.deepEqual(errors,[])
  report.complete=true
}finally{
  try{
    if(Object.keys(report).length)await writeFile(resolve(directory,'report.json'),JSON.stringify(report,null,2)+'\n')
  }finally{await browser.close()}
}
