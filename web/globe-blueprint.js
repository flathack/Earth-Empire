import * as T from 'three'

const types={TownCentre:'town',Granary:'granary',Farm:'farm',House:'house',Barracks:'barracks',Archery:'archery',Stable:'stable',Hospital:'hospital',Workshop:'siege',Launchpad:'launchpad'}

// The preview and the command use the same local tangent. Rotating around
// global Y would skew buildings near the equator and fail at the poles.
export function buildingForward(up,forward,steps){
  const axis=new T.Vector3(...up).normalize()
  return new T.Vector3(...forward).projectOnPlane(axis).normalize()
    .applyAxisAngle(axis,steps*Math.PI/12).toArray()
}

export function blueprint(sphere,models,canvas,project,submit){
  const root=new T.Group()
  root.visible=false
  sphere.add(root)
  const basis=new T.Matrix4(),side=new T.Vector3(),forward=new T.Vector3()
  let identity,entity,epoch,steps=0,point,node
  const materials=new Map()
  function tint(source){
    if(!materials.has(source)){
      const sample=source.clone()
      sample.transparent=true
      sample.opacity*=.58
      sample.depthWrite=false
      sample.color?.lerp(new T.Color(0x5ca7bf),.55)
      sample.emissive?.setHex(0x126484)
      materials.set(source,sample)
    }
    return materials.get(source)
  }
  function refresh(){
    const pose=identity&&point?.()
    if(!pose){
      root.visible=false
      return
    }
    if(!node){
      node=models.preview(entity,epoch)
      if(!node)return
      node.traverse(mesh=>{
        if(!mesh.isMesh)return
        mesh.castShadow=mesh.receiveShadow=false
        mesh.material=Array.isArray(mesh.material)?mesh.material.map(tint):tint(mesh.material)
      })
      root.add(node)
    }
    const up=root.position.fromArray(pose.up)
    forward.fromArray(buildingForward(pose.up,pose.forward,steps))
    root.quaternion.setFromRotationMatrix(basis.makeBasis(side.crossVectors(up,forward),up,forward))
    root.visible=true
  }
  function aim(next){
    if(!identity)return
    point=next
    refresh()
    submit()
  }
  canvas.addEventListener('pointermove',ev=>{
    if(!identity)return
    const {clientX,clientY}=ev
    aim(()=>project(clientX,clientY))
  })
  canvas.addEventListener('pointerleave',()=>aim(null))
  function select(kind,body,player,id){
    const type=types[kind]
    const key=type&&[type,id,body.id,player.seat,player.epoch].join(':')
    if(identity===key){
      if(key&&!node)refresh()
      return
    }
    identity=key
    steps=0
    node?.removeFromParent()
    node=null
    for(const material of materials.values())material.dispose()
    materials.clear()
    point=null
    if(key){
      entity={type,id,owner:player.seat,housing:type==='house'||type==='farm'?1:2}
      epoch=player.epoch
      root.scale.setScalar(1/body.radius)
      point=()=>{
        const rect=canvas.getBoundingClientRect()
        return project(rect.left+rect.width/2,rect.top+rect.height/2)
      }
    }
    refresh()
    submit()
  }
  function rotate(code){
    if(!identity||!['Comma','Period'].includes(code))return false
    steps=(steps+(code==='Comma'?1:23))%24
    refresh()
    submit()
    return true
  }
  return {select,refresh,rotate,aim,heading:(up,base)=>buildingForward(up,base,steps)}
}
