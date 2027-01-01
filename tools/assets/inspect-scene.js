import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

window.inspectScene=async()=>{
  const manager=new T.LoadingManager()
  let failed=false
  manager.onError=()=>{failed=true}
  const {scene}=await new GLTFLoader(manager).loadAsync('/model.glb')
  if(failed)throw Error('Eingebettete Ressource konnte nicht geladen werden')
  scene.updateMatrixWorld(true)
  let triangles=0,instances=0
  const notes=new Set(),textures=new Map(),bounds=new T.Box3()
  const point=new T.Vector3(),world=new T.Matrix4()
  scene.traverseVisible(mesh=>{
    if(mesh.isLight||mesh.isCamera)notes.add('Kamera oder Licht im Modell')
    if(!mesh.isMesh)return
    const g=mesh.geometry
    const index=g.index,pos=g.attributes.position
    const count=index?.count??pos.count
    if(!count||count%3)throw Error('Ungültige Dreiecksanzahl')
    if(!g.attributes.normal)notes.add('Vertexnormalen fehlen')
    if(!g.attributes.uv)notes.add('UV-Koordinaten fehlen')
    for(const material of [mesh.material].flat()){
      for(const field of ['map','normalMap','roughnessMap','metalnessMap','aoMap']){
        const tex=material[field]
        if(!tex){notes.add('Fehlende Textur: '+field);continue}
        const {width,height}=tex.image
        if(!width||!height)throw Error('Unlesbare Textur')
        if(!textures.has(tex.image))textures.set(tex.image,{width,height,channels:new Set()})
        textures.get(tex.image).channels.add(field)
        if(!g.getAttribute(tex.channel?'uv'+tex.channel:'uv'))notes.add('Fehlender UV-Kanal für '+field)
      }
    }
    const copies=mesh.isInstancedMesh?mesh.count:1
    for(let i=0;i<copies;i++){
      if(mesh.isInstancedMesh){
        mesh.getMatrixAt(i,world)
        world.premultiply(mesh.matrixWorld)
      }else world.copy(mesh.matrixWorld)
      instances++
      triangles+=count/3
      for(let j=0;j<count;j++){
        const k=index?index.getX(j):j
        if(k>=pos.count)throw Error('Index außerhalb der Geometrie')
        mesh.getVertexPosition(k,point).applyMatrix4(world)
        if(!Number.isFinite(point.lengthSq()))throw Error('Ungültige Weltkoordinaten')
        bounds.expandByPoint(point)
      }
    }
  })
  const size=bounds.getSize(new T.Vector3())
  if(!triangles||Math.min(...size.toArray())<=0)throw Error('Kein räumliches Gebäude in der aktiven Szene')
  const min=bounds.min.toArray()
  const result={triangles,instances,min,bounds:[...min,...bounds.max.toArray()],size:size.toArray(),
    notes:[...notes],textures:Array.from(textures.values(),t=>({...t,channels:[...t.channels]}))}

  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(1440,800)
  document.body.append(renderer.domElement)
  const studio=new T.Scene()
  studio.background=new T.Color(0xe4e9e9)
  const key=new T.DirectionalLight(0xfff0d9,2.4)
  key.position.set(3,5,4)
  studio.add(scene,key,new T.HemisphereLight(0xffffff,0xccc8be,1.8))
  // Nine 20 cm divisions at ground level. Preserve the authored origin.
  const x=bounds.max.x+.32,z=bounds.min.z
  for(let i=0;i<9;i++){
    const bar=new T.Mesh(new T.BoxGeometry(.09,.2,.09),new T.MeshBasicMaterial({color:i%2?0xffffff:0xb53922}))
    bar.position.set(x,.1+.2*i,z)
    studio.add(bar)
  }
  bounds.expandByPoint(new T.Vector3(x+.05,1.8,z+.05))
  bounds.expandByPoint(new T.Vector3(x,0,z))
  const center=bounds.getCenter(new T.Vector3()),radius=bounds.getSize(size).length()
  const step=Math.max(1,Math.ceil(radius/30))
  const grid=new T.GridHelper(step*60,60,0x6a8583,0xbcc9c8)
  grid.position.set(Math.round(center.x/step)*step,0,Math.round(center.z/step)*step)
  studio.add(grid)
  renderer.setScissorTest(true)
  for(const [i,direction] of [[0,[0,0,1]],[1,[.65,1.25,1]]]){
    const camera=new T.OrthographicCamera(-1,1,1,-1,.001,4*radius)
    camera.position.copy(center).addScaledVector(new T.Vector3(...direction).normalize(),radius*2)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    const projected=bounds.clone().applyMatrix4(camera.matrixWorldInverse).getSize(new T.Vector3())
    const half=Math.max(projected.x/.9,projected.y)*.57
    Object.assign(camera,{top:half,bottom:-half,left:-.9*half,right:.9*half})
    camera.updateProjectionMatrix()
    renderer.setViewport(i*720,0,720,800)
    renderer.setScissor(i*720,0,720,800)
    renderer.render(studio,camera)
  }
  return result
}
