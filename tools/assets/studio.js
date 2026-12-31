import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {finishesReady} from '/mount-finishes.js'
import {hunterModel,hunterPose} from '/hunter-model.js'
import {fighterModel} from '/fighter-model.js'
import {airfieldModel} from '/airfield.js'
import {navalYardModel} from '/naval-yard.js'
import {models,colors} from '/models.js'
import {fishingModel,dockPose,fishingPose} from '/fishing.js'
import {detail,pose} from '/people.js'
import {releaseRig} from '/rig.js'

export async function studio(mode){
  const model=await models()
  const extra=mode==='extras'?(await import('./model-extras.js')).extras():[]
  const concept=mode==='needs'?(await import('./concepts.js')).concept:null
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,1000)
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  const width=1024
  renderer.setSize(width,width)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  scene.background=new T.Color(0xe4e7e8)
  const sun=new T.DirectionalLight(0xfff0d8,2.25)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.bias=-.00015
  const fill=new T.DirectionalLight(0xd0e5ff,1.3)
  fill.position.set(1,2,-3)
  const floor=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShadowMaterial({opacity:.16}))
  floor.rotation.x=-Math.PI/2
  floor.receiveShadow=true
  scene.add(sun,sun.target,fill,floor,new T.HemisphereLight(0xf6faff,0xd7c9bd,1.72))
  function create(r){
    if(mode==='extras')return extra.find(o=>o.id===r.id).make()
    if(concept)return concept(r)
    if(mode==='parts'){
      if(r.glb)return new GLTFLoader().loadAsync('/'+r.source).then(g=>g.scene)
      const unit=model({id:0,type:'soldier',owner:0,unit:r.base},r.gear,r.age)
      const rider=unit.userData.rider??unit
      const part=r.mount?unit.userData.mount:rider.children[2].children[r.shield?0:1].children[0].children[0]
      part.removeFromParent()
      part.traverse(n=>{if(n.isMesh)n.visible=true})
      if(!r.mount)part.rotation.set(r.shield?Math.PI/2:0,0,r.shield?0:-.58)
      releaseRig(unit)
      return part
    }
    const {type,base,age,gear,heritage,level,family,variant=0}=r
    const e={id:variant,owner:0,type,unit:type==='soldier'?base:undefined,x:0,z:0}
    if(r.arena)e.arena=r.arena
    if(r.housing)e.housing=r.housing
    if(type==='airfield')return airfieldModel(colors[0],age,r.aviation>=2,r.aviation)
    if(type==='navalYard'){
      const yard=navalYardModel(colors[0],age)
      dockPose(yard,5)
      return yard
    }
    if(family==='fighter')return fighterModel(level,colors[0])
    if(family==='hunter'){
      const node=hunterModel(level,colors[0])
      hunterPose(node,e,0,4,false,false)
      return node
    }
    if(type==='boat'||type==='dock'){
      const armed=family==='frigate'||family==='war-raft'
      const node=fishingModel(type,colors[0],family==='transport',family==='vessel'?level:0,age,armed,armed?level:0,family==='transport'?level:0)
      if(type==='dock')dockPose(node,5)
      else fishingPose(node,e,0,4)
      return node
    }
    const node=model(e,gear,age,heritage)
    if(family==='person'){
      if(r.tool){
        e.order={type:r.tool==='hammer'?'build':'gather'}
        e.resource=r.tool==='axe'?'wood':'stone'
      }
      detail(node,4)
      pose(node,e,1430,false)
    }
    return node
  }
  window.renderOne=async r=>{
    const node=await create(r)
    if(await finishesReady()===false)throw Error("Missing material")
    scene.add(node)
    node.updateMatrixWorld(true)
    const box=new T.Box3(),local=new T.Box3(),mat=new T.Matrix4(),v=new T.Vector3(),points=[]
    let tris=0
    node.traverseVisible(n=>{
      if(!n.isMesh&&!n.isLine&&!n.isPoints)return
      const g=n.geometry,pos=g.getAttribute('position')
      if(!pos)return
      const count=n.isInstancedMesh?n.count:1
      tris+=n.isMesh?count*(g.index?.count??pos.count)/3:0
      if(n.isSkinnedMesh)n.skeleton.update()
      for(let j=0;j<count;j++){
        if(n.isInstancedMesh){n.getMatrixAt(j,mat);mat.premultiply(n.matrixWorld)}
        else mat.copy(n.matrixWorld)
        local.makeEmpty()
        if(n.isSkinnedMesh||r.source==='web/deer.js'){
          for(let k=0;k<pos.count;k++)local.expandByPoint(n.getVertexPosition(k,v).applyMatrix4(mat))
        }else{
          if(!g.boundingBox)g.computeBoundingBox()
          local.copy(g.boundingBox).applyMatrix4(mat)
        }
        box.union(local)
        for(let i=0;i<8;i++)points.push(new T.Vector3(i&1?local.min.x:local.max.x,i&2?local.min.y:local.max.y,i&4?local.min.z:local.max.z))
      }
    })
    const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3()),span=size.length()
    if(!points.length||!Number.isFinite(span)||span<=0)throw Error('Missing bounds '+r.id)
    const person=r.family==='person'&&size.y>size.z
    camera.position.set(person?.42:1.04,person?.21:.73,1.48).normalize().multiplyScalar(3*span).add(center)
    if(r.arena===2)camera.position.set(.9,1.42,1.55).normalize().multiplyScalar(3*span).add(center)
    // Use the diagonal of the square image for the 100 m runway.
    if(r.aviation===4)camera.position.set(1,2.1,1).normalize().multiplyScalar(3*span).add(center)
    if(r.family==='navalYard')camera.position.set(.82,.75,-1.55).normalize().multiplyScalar(3*span).add(center)
    if(r.family==='fighter')camera.position.set(1.45,1.56,1.12).normalize().multiplyScalar(3*span).add(center)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    const frame=new T.Box3().setFromPoints(points.map(p=>p.applyMatrix4(camera.matrixWorldInverse)))
    const extent=frame.getSize(v),half=.55*Math.max(extent.x,extent.y)
    frame.getCenter(v)
    Object.assign(camera,{left:v.x-half,right:v.x+half,bottom:v.y-half,top:v.y+half,near:span*.01,far:span*8})
    camera.updateProjectionMatrix()
    floor.scale.setScalar(20*span)
    floor.position.copy(center);floor.position.y=box.min.y-.002*span
    sun.position.set(-1.7,3,2.1).multiplyScalar(span).add(center)
    sun.target.position.copy(center)
    sun.shadow.normalBias=.001*span
    Object.assign(sun.shadow.camera,{left:-span,right:span,bottom:-span,top:span,near:.01*span,far:8*span})
    sun.shadow.camera.updateProjectionMatrix()
    renderer.render(scene,camera)
    const uri=renderer.domElement.toDataURL('image/webp',.94)
    if(!uri.startsWith('data:image/webp;'))throw Error('WebP unavailable')
    scene.remove(node)
    if(r.family==='person')releaseRig(node)
    return {image:uri.split(',')[1],dimensions:size.toArray().map(n=>+n.toFixed(3)),triangles:Math.round(tris)}
  }
  return extra.map(({make,...row})=>row)
}
