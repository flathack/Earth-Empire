import * as T from 'three'
import {buildStage} from './globe-sites.js'
import {launchEffects} from './launch-effects.js'
import {globeArrivals} from './globe-arrivals.js'
import {lunarSupply,supplyModel} from './lunar-supplies.js'
import {localBuildings} from './building-assets.js'
import {models,colors} from './models.js'
import {pose,detail,useFigures} from './people.js'
import {actorBase} from './actor-preview.js'
import {figureAssets} from './figure-assets.js'
import {treeDetail} from './tree-model.js'
import {releaseRig} from './rig.js'

const types={Launchpad:'launchpad',TownCentre:'town',Barracks:'barracks',Villager:'villager',Soldier:'soldier',
  Tree:'tree',Berries:'berries',Mineral:'stone',Iron:'iron',Gold:'gold',Stone:'stone'}

export function surfaceModels(renderer,scene,camera,sphere,software,submit,wear){
  renderer.localClippingEnabled=true
  const sun=new T.DirectionalLight(0xffefd7,2.4)
  const sky=new T.HemisphereLight(0xf1f6ff,0xa69578,1.35)
  sky.position.set(0,0,1)
  sun.target.position.set(0,0,1)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(2048)
  sun.shadow.bias=-.00015
  // The atlas triangles can fall several decimetres below the true surface.
  // Project shadows onto a fine spherical cap centred on the camera target.
  const cap=new T.PlaneGeometry(1,1,100,100)
  const shade=new T.Mesh(cap,new T.ShadowMaterial({
    opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }))
  shade.receiveShadow=true
  shade.visible=false
  scene.add(shade)
  scene.add(sun,sun.target,sky)
  const arrivals=globeArrivals(sphere,colors)
  const entries=new Map(),normal=new T.Vector3(),forward=new T.Vector3(),side=new T.Vector3()
  const basis=new T.Matrix4(),localEye=new T.Vector3()
  let factory,loading,radius,raf,previous=0
  function remove(entry){
    entry.stage?.dispose()
    entry.effects?.dispose()
    entry.root.removeFromParent()
    if(entry.person&&entry.node)releaseRig(entry.node)
    entries.delete(entry.e.id)
  }
  let world,sites=[]
  let assets
  function sync(frame,body,refresh){
    world=body
    sites=frame.entities.filter(e=>['TownCentre','Launchpad','Barracks'].includes(e.kind))
    arrivals.sync(frame,body,performance.now())
    if(!loading&&frame.entities.length){
      loading=Promise.all([models(),localBuildings(renderer),actorBase()]).then(([make,library,base])=>{
        useFigures(base?figureAssets(renderer,base+'figuren/'):null)
        factory=make
        assets=library
        refresh()
      }).catch(error=>console.warn('Globe models',error))
    }
    const typeOf=kind=>lunarSupply(body,kind)??types[kind]
    const rows=new Map(frame.entities.map(row=>[row.id,row]))
    for(const entry of entries.values()){
      const row=rows.get(entry.e.id)
      if(!row||entry.e.owner!==(row.owner??-1)||radius!==body.radius||entry.epoch!==epoch(row)||typeOf(row.kind)!==entry.e.type)remove(entry)
    }
    function epoch(row){
      if(row.owner===frame.player.seat)return frame.player.epoch
      // Representatives of the four building styles. Older packets and
      // non-building contacts retain the original neutral appearance.
      return [3,6,9,12][row.building_style]??3
    }
    if(radius!==body.radius){
      radius=body.radius
      const vertices=cap.attributes.position
      for(let i=0;i<vertices.count;i++){
        const x=(i%101-50)*2.8/radius,y=(50-Math.floor(i/101))*2.8/radius
        vertices.setXYZ(i,x,y,Math.sqrt(Math.max(0,1-x*x-y*y)))
      }
      vertices.needsUpdate=true
      cap.computeBoundingSphere()
      sun.position.set(-45/radius,52/radius,1+70/radius)
      const reach=65/radius
      Object.assign(sun.shadow.camera,{left:-reach,right:reach,top:reach,bottom:-reach,near:1/radius,far:220/radius})
      sun.shadow.camera.updateProjectionMatrix()
      sun.shadow.normalBias=.023/radius
    }
    const launches=new Map()
    for(const flight of frame.flights)for(const id of flight.pads??[]){
      launches.set(id,Math.min(flight.elapsed,launches.get(id)??Infinity))
    }
    for(const row of rows.values()){
      const type=typeOf(row.kind)
      if(!type)continue
      let entry=entries.get(row.id)
      if(!entry){
        const e={id:row.id,type,owner:row.owner??-1,housing:2}
        // Globe soldiers are generic melee troops. Match their spear and UI icon.
        if(type==='soldier')e.unit='spearman'
        const root=new T.Group()
        root.scale.setScalar(1/radius)
        root.position.fromArray(row.up)
        root.visible=false
        sphere.add(root)
        entry={root,e,person:type==='villager'||type==='soldier',epoch:epoch(row)}
        entries.set(row.id,entry)
      }
      entry.row=row
      if(type==='launchpad'&&!row.builder){
        const elapsed=launches.get(row.id)
        if(elapsed!==entry.elapsed){
          entry.elapsed=elapsed
          entry.received=performance.now()
        }
      }
      const {order}=row
      entry.e.order={type:order?.Gather?'gather':order?.FoundBuilding?'build':order?.Attack?'attack':order?.MoveTo?'move':'idle'}
      const resource=typeOf(rows.get(order?.Gather?.resource_id)?.kind)
      entry.e.resource=resource==='tree'?'wood':resource
    }
  }
  const frustum=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Sphere()
  function update(marks,metres){
    let count=0
    sphere.updateMatrix()
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      .multiply(sphere.matrix))
    localEye.copy(camera.position).applyQuaternion(sphere.quaternion.clone().invert())
    if(world)wear?.globe(sites,world,new T.Vector3(0,0,1).applyQuaternion(sphere.quaternion.clone().invert()))
    for(const {node:pin,row} of marks.values()){
      const entry=entries.get(row.id)
      // A roof or crown can remain on screen after its base has left it.
      bounds.center.fromArray(row.up)
      bounds.radius=(entry?.person?3:18)/radius
      const show=!!(factory&&entry&&metres<125&&
        (!pin.hidden||bounds.center.dot(localEye)>1&&frustum.intersectsSphere(bounds)))
      pin.classList.toggle('modelled',show)
      if(!entry)continue
      const {root,e}=entry
      if(!show){root.visible=false;continue}
      if(entry.node&&assets?.arrived(entry.node,e,entry.epoch)){
        entry.node.removeFromParent()
        entry.node=null
      }
      if(!entry.node){
        entry.node=e.type==='lumber'||e.type==='rations'?supplyModel(e.type,e.id):
          assets?.create(e,colors[e.owner],entry.epoch)??factory(e,undefined,entry.epoch)
        root.add(entry.node)
        if(e.type==='launchpad'&&!row.builder)entry.effects=launchEffects(entry.node)
      }
      if(row.builder){
        if(entry.stage?.node!==entry.node){
          entry.stage?.dispose()
          entry.stage=buildStage(root,entry.node,e.type)
        }
        entry.stage.update(row.up,sphere.quaternion,radius,row.progress)
      }
      normal.fromArray(row.up)
      if(!root.visible||!entry.person)root.position.copy(normal)
      root.visible=true
      forward.fromArray(row.forward).projectOnPlane(normal).normalize()
      root.quaternion.setFromRotationMatrix(basis.makeBasis(side.crossVectors(normal,forward),normal,forward))
      const distance=normal.distanceTo(localEye)*radius
      if(entry.node.userData.external){
        assets.detail(entry.node,distance,software)
        pin.dataset.asset=entry.node.userData.assetId
      }else delete pin.dataset.asset
      if(entry.person)detail(entry.node,distance,software)
      if(e.type==='tree')treeDetail(entry.node,distance,software)
      count++
    }
    count+=arrivals.update(metres,radius,localEye,frustum)
    shade.visible=renderer.shadowMap.enabled=count>0&&!software
    if(count&&!raf)raf=requestAnimationFrame(animate)
    if(!count&&raf){
      cancelAnimationFrame(raf)
      raf=previous=0
      submit()
    }
  }
  function animate(now){
    if(software&&previous&&now-previous<1000/12){
      raf=requestAnimationFrame(animate)
      return
    }
    const blend=1-Math.exp((previous-now)/55)
    previous=now
    arrivals.animate(now)
    for(const {root,node,person,e,row,effects,elapsed,received} of entries.values()){
      if(!root.visible)continue
      if(effects)effects.pose(elapsed===undefined?0:elapsed/10+T.MathUtils.clamp(now-received,0,100)/1000)
      if(!person)continue
      normal.fromArray(row.up)
      const moving=root.position.distanceTo(normal)*radius>.015
      root.position.lerp(normal,blend).normalize()
      pose(node,e,now,moving)
    }
    submit()
    raf=requestAnimationFrame(animate)
  }
  function pick(ray){
    let best,distance=Infinity
    for(const {root,row,stage} of entries.values()){
      if(!root.visible)continue
      const hits=ray.intersectObject(root,true)
      const hit=stage?hits.find(stage.accepts):hits[0]
      if(hit&&hit.distance<distance){distance=hit.distance;best=row}
    }
    return best
  }
  function clear(){
    arrivals.clear()
    for(const entry of entries.values())remove(entry)
    update(new Map(),Infinity)
  }
  return {sync,update,pick,clear}
}
