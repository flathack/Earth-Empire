import * as T from 'three'
import {kernel} from './kernel.js'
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
import {sighted} from './globe-land.js'
import {releaseRig} from './rig.js'
import {snowy} from './sky-state.js'
import {yardDetail} from './continental-yard.js'
import {siteTypes,unitKinds,spells} from './globe-kinds.js'
import {globeCalamities} from './globe-calamities.js'
import {roofFires} from './damage-fx.js'
import {isWonder,wonderTypes} from './wonders.js'

const types={...siteTypes,...unitKinds,
  Tree:'tree',Berries:'berries',Mineral:'stone',Iron:'iron',Gold:'gold',Stone:'stone'}

const machine=node=>node.userData.poseRam??node.userData.poseLauncher??node.userData.poseGun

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
  const shade=new T.Mesh(cap,sighted(new T.ShadowMaterial({
    opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }),sphere.material.uniforms,.02))
  shade.receiveShadow=true
  shade.visible=false
  scene.add(shade)
  scene.add(sun,sun.target,sky)
  const arrivals=globeArrivals(sphere,colors),calamities=globeCalamities(sphere),fires=roofFires()
  const entries=new Map(),normal=new T.Vector3(),forward=new T.Vector3(),side=new T.Vector3()
  const basis=new T.Matrix4(),localEye=new T.Vector3()
  let factory,loading,radius,raf,previous=0,climate=()=>0
  function remove(entry){
    entry.stage?.dispose()
    entry.effects?.dispose()
    entry.fire?.geometry.dispose()
    entry.root.removeFromParent()
    if(entry.person&&entry.node)releaseRig(entry.node)
    entries.delete(entry.row.id)
  }
  let world,sites=[]
  let assets
  // The wonders were drawn for the compact maps, where a person passes their
  // gates with ease. Here they fill the same site as the large arena.
  function construct(e,epoch,gear,climate=0){
    if(e.type==='colosseum')e={...e,arena:2}
    const node=assets?.create(e,colors[e.owner],epoch)??factory(e,gear,epoch,0,climate)
    if(isWonder(e.type)&&e.type!=='colosseum')node.scale.multiplyScalar(kernel.arena_radius()/4)
    return node
  }
  function sync(frame,body,refresh){
    world=body
    sites=frame.entities.filter(e=>siteTypes[e.kind])
    arrivals.sync(frame,body,performance.now())
    calamities.sync(frame,body,performance.now())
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
      const row=rows.get(entry.row.id)
      if(!row||entry.e.unit!==row.unit||entry.e.owner!==(row.owner??-1)||radius!==body.radius||entry.epoch!==epoch(row)||typeOf(row.kind)!==entry.e.type)remove(entry)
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
        // Site IDs are strings. Only the model uses the numeric builder ID for its variant.
        const e={id:type==='house'&&row.builder?row.builder:row.id,type,unit:row.unit,owner:row.owner??-1,housing:type==='house'||type==='farm'?1:2}
        const root=new T.Group()
        root.scale.setScalar(1/radius)
        root.position.fromArray(row.up)
        root.visible=false
        sphere.add(root)
        entry={root,e,person:!!unitKinds[row.kind],epoch:epoch(row)}
        entries.set(row.id,entry)
      }
      // Spread a walking step over the server interval, even at 0.5x.
      // Re-rendering the HUD must not restart an in-flight step.
      if(entry.person&&entry.root.visible&&frame.tickMs>100&&entry.row!==row){
        normal.fromArray(row.up)
        if(normal.distanceToSquared(entry.root.position)>0&&
          (!entry.row||!normal.equals(forward.fromArray(entry.row.up)))){
          entry.from??=new T.Vector3()
          entry.from.copy(entry.root.position)
          entry.started=performance.now()
          entry.duration=frame.hold??frame.tickMs
        }
      }
      // Reload in ticks. The stroke of a machine starts at a confirmed shot.
      if(row.reload!==entry.row?.reload)entry.fired=performance.now()
      entry.tick=frame.tickMs||100
      entry.row=row
      if(type==='launchpad'&&!row.builder){
        const elapsed=launches.get(row.id)
        if(elapsed!==entry.elapsed){
          entry.elapsed=elapsed
          entry.received=performance.now()
        }
      }
      const {order}=row
      entry.e.order={type:order?.Gather?'gather':order?.FoundBuilding?'build':order?.Attack?'attack':order?.Convert||order?.Invoke?'convert':order?.MoveTo?'move':'idle'}
      const resource=typeOf(rows.get(order?.Gather?.resource_id)?.kind)
      entry.e.resource=resource==='tree'?'wood':resource
    }
  }
  // The visual root follows the interpolated feet and its Y axis is the
  // surface normal. Shared bands sit just above the local tangent plane.
  const foundations={granary:kernel.barracks_radius(),farm:kernel.housing_radius(),house:kernel.housing_radius(),town:4.8,barracks:kernel.barracks_radius(),archery:kernel.barracks_radius(),stable:kernel.barracks_radius(),hospital:kernel.barracks_radius(),university:kernel.barracks_radius(),temple:kernel.barracks_radius(),siege:kernel.barracks_radius(),launchpad:4.8,
    ...Object.fromEntries(wonderTypes.map(type=>[type,kernel.arena_radius()]))}
  const largeBand=new T.RingGeometry(.976,1,96).rotateX(-Math.PI/2)
  const smallBand=new T.RingGeometry(.90,1,64).rotateX(-Math.PI/2)
  const bands=new Map()
  // Everyone sees who is ill and what burns.
  const sick=Object.fromEntries(['Malaria','Plague'].map(key=>[key,
    new T.MeshBasicMaterial({color:spells[key].color,transparent:true,opacity:.75,depthWrite:false,toneMapped:false})]))
  function afflict(entry){
    const {row,root}=entry,building=siteTypes[row.kind]&&!row.builder&&row.owner!==null
    if(row.affliction){
      if(!entry.ill){
        entry.ill=new T.Mesh(smallBand,sick.Malaria)
        entry.ill.position.y=.03
        entry.ill.raycast=()=>{}
        root.add(entry.ill)
      }
      entry.ill.material=sick[row.affliction]
      entry.ill.scale.setScalar(1.25*(entry.node.userData.mountRadius??.63))
    }
    if(entry.ill)entry.ill.visible=!!row.affliction
    const health=row.hp/row.max_hp
    if(building&&!entry.fire&&(row.burning||health<.45)){
      entry.fire=fires.create(entry.e,entry.epoch)
      if(entry.fire){
        // The wonders grew with their arena, and so did their roofs.
        if(isWonder(entry.e.type)&&entry.e.type!=='colosseum')entry.fire.scale.setScalar(kernel.arena_radius()/4)
        root.add(entry.fire)
      }
    }
    entry.fire?.userData.burn(health,!!row.burning)
  }
  function highlight({node,row}){
    const entry=entries.get(row.id)
    if(!entry?.root.visible)return
    const classes=node.classList
    const color=classes.contains('inBox')?0xffbe47:classes.contains('selected')?0xffe09b:
      classes.contains('attackTarget')||classes.contains('enemy')?0xff755d:classes.contains('workTarget')?0x93e7ac:null
    if(!color){
      if(entry.band)entry.band.visible=false
      return
    }
    if(!bands.has(color))bands.set(color,new T.MeshBasicMaterial({color,toneMapped:false}))
    const material=bands.get(color),foundation=foundations[entry.e.type]
    if(!entry.band){
      const band=new T.Mesh(foundation?largeBand:smallBand,material)
      band.position.y=.018
      band.raycast=()=>{} // Visual feedback must never intercept a ground command.
      entry.root.add(band)
      entry.band=band
    }
    entry.band.visible=true
    entry.band.material=material
    entry.band.scale.setScalar(foundation??(entry.person?Math.max(entry.node?.userData.mountRadius??.63,entry.metres*.012):1.24))
  }
  const frustum=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Sphere()
  function update(marks,metres){
    let count=0
    sphere.updateMatrix()
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      .multiply(sphere.matrix))
    localEye.copy(camera.position).applyQuaternion(sphere.quaternion.clone().invert())
    if(world)wear?.globe(sites,world,new T.Vector3(0,0,1).applyQuaternion(sphere.quaternion.clone().invert()))
    for(const mark of marks.values()){
      const {node:pin,row}=mark
      const entry=entries.get(row.id)
      // A roof or crown can remain on screen after its base has left it.
      bounds.center.fromArray(row.up)
      bounds.radius=(entry?.person?3:isWonder(entry?.e.type)?30:18)/radius
      const show=!!(factory&&entry&&metres<125&&
        (!pin.hidden||bounds.center.dot(localEye)>1&&frustum.intersectsSphere(bounds)))
      pin.classList.toggle('modelled',show)
      if(!entry)continue
      const {root,e}=entry
      if(!show){root.visible=false;entry.from=null;continue}
      if(entry.node&&assets?.arrived(entry.node,e,entry.epoch)){
        entry.node.removeFromParent()
        entry.node=null
      }
      if(!entry.node){
        entry.node=e.type==='lumber'||e.type==='rations'?supplyModel(e.type,e.id):
          construct(e,entry.epoch,row.gear,e.type==='tree'?climate(row.up):0)
        root.add(entry.node)
        if(foundations[e.type])snowy(entry.node)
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
      entry.metres=metres
      highlight(mark)
      afflict(entry)
      forward.fromArray(row.forward).projectOnPlane(normal).normalize()
      root.quaternion.setFromRotationMatrix(basis.makeBasis(side.crossVectors(normal,forward),normal,forward))
      const distance=normal.distanceTo(localEye)*radius
      if(entry.node.userData.external){
        assets.detail(entry.node,distance,software)
        pin.dataset.asset=entry.node.userData.assetId
      }else delete pin.dataset.asset
      if((e.type==='stable'||e.type==='siege')&&!entry.node.userData.external)yardDetail(entry.node,distance,software)
      // Guns and rams choose their own detail while they roll.
      entry.distance=distance
      if(entry.person&&!machine(entry.node))detail(entry.node,distance,software)
      if(e.type==='tree')treeDetail(entry.node,distance,software)
      count++
    }
    count+=arrivals.update(metres,radius,localEye,frustum)+calamities.update(metres,localEye,frustum)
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
    const blend=1-Math.exp((previous-now)/55),step=(now-previous)/1000
    previous=now
    arrivals.animate(now)
    calamities.animate(now)
    fires.clock(now)
    for(const entry of entries.values()){
      const {root,node,person,e,row,effects,elapsed,received}=entry
      if(!root.visible)continue
      if(effects)effects.pose(elapsed===undefined?0:elapsed/10+T.MathUtils.clamp(now-received,0,100)/1000)
      if(!person){
        // Trees and walls tremble as long as the earth does.
        const tremor=calamities.tremor(root.position)
        if(tremor||entry.shaken)node.rotation.z=(entry.shaken=tremor)*Math.sin(now*.05+row.up[0]*9e3)
        continue
      }
      normal.fromArray(row.up)
      const moving=root.position.distanceTo(normal)*radius>.015
      const before=forward.copy(root.position)
      if(entry.from){
        const fraction=T.MathUtils.clamp((now-entry.started)/entry.duration,0,1)
        root.position.lerpVectors(entry.from,normal,fraction).normalize()
        if(fraction===1)entry.from=null
      }else root.position.lerp(normal,blend).normalize()
      // Hooves and wheels follow the ground that was really covered.
      if(node.userData.mount)node.userData.odometer=(node.userData.odometer??0)+before.distanceTo(root.position)*radius
      const run=machine(node)
      if(run){
        const age=row.reload?kernel.reload_ticks(row.interval)-row.reload+(now-entry.fired)/entry.tick:Infinity
        run(entry.distance,software,age,undefined,Math.min(.1,step))
      }else pose(node,e,now,moving)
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
    calamities.clear()
    for(const entry of entries.values())remove(entry)
    update(new Map(),Infinity)
  }
  return {lights:{sun,sky},climate(read){climate=read},animated:()=>!!raf,sync,update,pick,clear,highlight,preview:(e,epoch)=>factory&&construct(e,epoch)}
}
