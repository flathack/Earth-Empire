import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {conceptIds,previewIds} from './building-assets.js'

const canvas=document.querySelector('canvas'),info=document.querySelector('output')
const model=document.querySelector('#model'),level=document.querySelector('#level'),reset=document.querySelector('button')
async function start(){
  const {version,ids}=await (await fetch('/model-preview/index.json',{cache:'no-store'})).json()
  const available=previewIds.filter(id=>ids.includes(id))
  if(!available.length||!(/^[a-f0-9]{64}$/).test(version)){
    info.value='Keine lokalen Modelle verfügbar. Die Vorschau benötigt den Docker-Zusatz compose.models.yaml.'
    return
  }
  for(const id of available)model.add(new Option(id,id))
  const initial=new URLSearchParams(location.search).get('id')
  if(available.includes(initial))model.value=initial
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.02,2000)
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  scene.background=new T.Color(0x9caead)
  scene.fog=new T.FogExp2(scene.background,.009)
  const light=new T.DirectionalLight(0xffefd6,2.4)
  light.castShadow=true
  light.shadow.mapSize.setScalar(2048)
  light.shadow.normalBias=.018
  scene.add(light,new T.HemisphereLight(0xf6faff,0xb4a589,1.65))
  const floor=new T.Mesh(new T.PlaneGeometry(900,900),new T.MeshStandardMaterial({color:0x777e70}))
  floor.rotation.x=-Math.PI/2
  floor.receiveShadow=true
  floor.position.y=-.015
  scene.add(floor,new T.GridHelper(180,180,0x444d49,0x73776e))
  const controls=new OrbitControls(camera,canvas)
  controls.maxPolarAngle=Math.PI*.492
  const draw=()=>renderer.render(scene,camera)
  controls.addEventListener('change',draw)
  const target=new T.Vector3()
  let radius=1,current,sequence=0
  function frame(){
    controls.target.copy(target)
    const halfAngle=Math.atan(Math.tan(Math.PI/10)*Math.min(camera.aspect,1))
    camera.position.set(.9,.82,1.3).setLength(radius*1.12/Math.sin(halfAngle)).add(target)
    controls.update()
    draw()
  }
  reset.onclick=frame
  new ResizeObserver(()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    frame()
  }).observe(canvas)
  const ktx=new KTX2Loader().setTranscoderPath('/vendor/three/examples/jsm/libs/basis/').detectSupport(renderer)
  const loader=new GLTFLoader().setKTX2Loader(ktx)
  function release(root){
    root.removeFromParent()
    const resources=new Set()
    root.traverse(m=>{
      if(!m.isMesh)return
      resources.add(m.geometry)
      for(const mat of [m.material].flat()){
        resources.add(mat)
        for(const value of Object.values(mat))if(value?.isTexture)resources.add(value)
      }
    })
    for(const resource of resources)resource.dispose()
  }
  async function show(){
    const token=++sequence,id=model.value,n=level.selectedIndex
    info.value='Lade '+id+' …'
    delete canvas.dataset.loaded
    try{
      const file=n?'lod'+n:id
      const {scene:root}=await loader.loadAsync('/model-preview/'+version+'/'+id+'/'+file+'.glb')
      if(token!==sequence)return release(root)
      const bounds=new T.Box3().setFromObject(root,true),size=bounds.getSize(new T.Vector3())
      let triangles=0
      root.traverse(m=>{
        if(!m.isMesh)return
        m.castShadow=m.receiveShadow=true
        triangles+=(m.geometry.index??m.geometry.attributes.position).count/3
      })
      const changed=current?.name!==id
      if(current)release(current)
      root.name=id
      scene.add(root)
      current=root
      if(changed){
        bounds.getCenter(target)
        radius=Math.max(1,size.length()/2)
        light.position.set(-2,3,2).multiplyScalar(radius)
        const r=radius*2.5
        Object.assign(light.shadow.camera,{left:-r,right:r,top:r,bottom:-r,far:r*4})
        light.shadow.camera.updateProjectionMatrix()
        scene.fog.density=.04/radius
        frame()
      }else draw()
      const dimensions=[size.x,size.z,size.y].map(v=>v.toLocaleString('de',{maximumFractionDigits:2})).join(' × ')
      info.value=(conceptIds.includes(id)?'Entwurf':'Spielmodell')+' · B × T × H '+dimensions+' m · '+triangles.toLocaleString('de')+' Dreiecke'
      canvas.dataset.loaded=id+'/'+n
      history.replaceState(null,'','?id='+encodeURIComponent(id))
    }catch(error){
      if(token!==sequence)return
      if(current)release(current)
      current=null
      draw()
      info.value='Modell nicht verfügbar. Bitte Seite neu laden.'
      console.error(error)
    }
  }
  model.onchange=level.onchange=show
  model.disabled=level.disabled=reset.disabled=false
  await show()
}
start().catch(error=>{
  info.value='Lokale Modellansicht nicht verfügbar.'
  console.error(error)
})
