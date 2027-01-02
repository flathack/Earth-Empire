import {townStyle,nextTownPeriod} from './town-centre.js'
import {reconSight} from './recon.js'
import {localBuildings} from './building-assets.js'
import {actorBase} from './actor-preview.js'
import {figureAssets} from './figure-assets.js'
import {unitAssets} from './unit-assets.js'
import {yardDetail} from './continental-yard.js'
import {groundRing} from './ground-ring.js'
import {metalPrice} from './metallurgy.js'
import {wardrobe,portrait as civicPortrait} from './civilization-portrait.js'
import {fieldDetail} from './continental-farm.js'
import {stableDetail,stableProgress} from './stable-model.js'
import {syncWatch} from './deck-motion.js'
import {resourceCells} from './resource-cells.js'
import {hasDetail,treeDetail} from './tree-model.js'
import {prepareScenery,sceneryDetail} from './scenery.js'
import {berryDetail} from './berry-model.js'
import {volcanoes} from './volcano.js'
import {landingView} from './landing-view.js'
import {fitWall,fortProgress} from './fort-model.js'
import {epochModelTypes,epochStyle} from './epoch-style.js'
import {operationalDock} from './shipyard.js'
import {occlusion} from "./occlusion.js"
import {medicalRank} from './medicine.js'
import {activeTemple,hurricaneOf,targetedSpell,invocationTarget,patterns,specialist,templeRadius,faithRange} from './faith.js'
import {crowd} from './crowd.js'
import {fixResourcePose,forestCrowd,mountCrowd} from './mount-crowd.js'
import {bindings,gameKey,keyCode,minimapPoint} from './controls.js'
import {supports} from './foundation.js'
import {worldSize,isGenerated,terrainHeight} from './terrain-rules.js'
import {oceanBerth,lacksMotorBerth} from './shore-sites.js'
import {sightOutline} from './sight.js'
import {kernel} from './kernel.js'
import {surfaceHit,hillPitch,reliefChart} from './map-view.js'
import {isBuilding,sightBonus,entitySight} from './building-stats.js'
import {cameraPitch,plainsYaw,constructionDepth} from './camera.js'
import {marchView} from './march-view.js'
import {moraleView} from './morale-view.js'
import {wonderProgress} from './wonder-models.js'
import {isFort,wallLine,fortRank,towerRange,fortSupported} from './forts.js'
import {fortFacing,lineFacing} from './fort-orientation.js'
import {isWonder,arenaVersion} from './wonders.js'
import {siteYaw,runwaySite,checkSite,fieldMinimum,fieldReach,hasFieldSpace,housingVersion,isShoreBuilding,footprint,buildings,buildPrice} from './construction.js'
import {scaffold} from './scaffold.js'
import {damageEffects} from './damage-fx.js'
import {hasRuin,ruins} from './ruins.js'
import {wrecks} from './wrecks.js'
import {bodies} from './bodies.js'
import {civic,isDepot} from './civic.js'
import {fireEffects} from './fire.js'
import {catalogue} from './army.js'
import {workshopDetail} from './siege-workshop.js'
import {roofDetail} from './lodge.js'
import {pose,detail,nearQueue,useFigures} from './people.js'
import {releaseRig} from './rig.js'
import {fighterLayer} from './fighter-model.js'
import {airfieldModel,airfieldProgress,markAirfield} from './airfield.js'
import {navalYardModel} from './naval-yard.js'
import {hunterModel,hunterPose} from './hunter-model.js'
import {fishingModel,dockPose,fishingPose} from './fishing.js'
import {deer,deerSample,animateDeer,beginDeerFall,animateDeerFall} from './deer.js'
import {wildlife} from './wildlife.js'
import {fog} from './fog.js'
import {calmSeason,skyState,snowy} from './sky-state.js'
import * as T from 'three'
import {prepareLandscape,plainsHeight} from './landscape.js'
import {models,colors} from './models.js'
import {fullyVisible,modelLevel,nearWater,needsModelRebuild} from './model-key.js'

function specialModel(e,team,epoch,aviation,submarines){
  const {type,transport,level,warRaft,frigateLevel,ferryLevel}=e
  if(type==='airfield')return airfieldModel(team,epoch,aviation>=2,aviation)
  if(type==='boat'&&e.hunter)return hunterModel(e.hunterLevel,team,e.ocean)
  return type==='navalYard'?navalYardModel(team,epoch,submarines===4):
    fishingModel(type,team,transport,level,epoch,warRaft,frigateLevel,ferryLevel)
}

const figureTypes=new Set(['villager','soldier','priest','prophet'])

export async function view(canvas,map,onRecovered,measure){
  const params=new URLSearchParams(location.search)
  const lite=params.has('lite')
  const fps=Number(params.get('fps'))
  const frameMs=Number.isFinite(fps)&&fps>=.1?1000/fps:0
  // The opt-in load probe counts completed render calls only. Skipped
  // animation callbacks, hidden tabs and lost contexts must not count.
  const probe=params.get('frameProbe')==='1'
  let nextRender=0,frameFence=null
  const renderer=new T.WebGLRenderer({canvas,antialias:!lite})
  const contextLost=()=>renderer.getContext().isContextLost()
  let recovering=false
  canvas.addEventListener('webglcontextrestored',()=>{
    // Ignore the old frame deadline, even when the software cap is 0.1 Hz.
    nextRender=0
    frameFence=null
    recovering=true
  })
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.15
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,360)
  scene.matrixAutoUpdate=false
  scene.updateMatrix()
  const drawCrowd=crowd(scene),figures=[],nearby=nearQueue()
  const skipMatrix=()=>{}
  function setBoneAutoUpdate(node,enabled){
    const target=node.userData.rider??node
    if(target.userData.bonesAuto===enabled)return
    target.userData.bonesAuto=enabled
    for(let i=0;i<3&&i<target.children.length;i++){
      const branch=target.children[i]
      if(enabled)delete branch.updateMatrixWorld
      else branch.updateMatrixWorld=skipMatrix
    }
  }
  const mounted=mountCrowd(scene),mounts=[]
  const forest=forestCrowd(scene,true),resources=[],animated=[],actors=[],cells=resourceCells(scene)
  const minerals=new Set(['stone','iron','gold'])
  scene.onBeforeRender=(_,world,eye)=>{
    cells.prepare(eye,eye===camera?sun:null)
    if(eye!==camera)return
    drawCrowd(figures)
    mounted.prepare(mounts,camera)
    const trees=distance>=80?resources:[]
    forest.prepare(trees,camera)
  }
  scene.background=new T.Color(0xdce6e6)
  scene.fog=new T.FogExp2(0xdce6e6,.009)
  const sun=new T.DirectionalLight(0xffe6bd,3.2)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(lite?512:2048)
  Object.assign(sun.shadow.camera,{left:-37,right:37,top:37,bottom:-37,near:1,far:150})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=.035
  sun.shadow.bias=-.0002
  const dome=new T.HemisphereLight(0xf1f6ff,0xa69578,1.45)
  scene.add(sun,sun.target,dome)
  // Older maps keep their permanent afternoon light.
  let heavens,skyOn=true,skyReport
  const external=new URLSearchParams(location.search).get('modelle')==='1'
  const [buildTerrain,procedural,assets,base]=await Promise.all([
    prepareLandscape(lite),models(),localBuildings(renderer),actorBase(),external&&prepareScenery(renderer)
  ])
  useFigures(base?figureAssets(renderer,base+'figuren/'):null)
  const model=(e,rules,gear,epoch,heritage,climate)=>{
    const team=colors[e.owner]
    const node=assets?.create(e,team,epoch,rules)??specialModel(e,team,epoch,rules.aviation,rules.submarines)??procedural(e,gear,epoch,heritage,climate)
    units?.attach(node,e,team,epoch)
    return node
  }
  const mask=fog()
  let yards=[],wearCell
  const units=base?unitAssets(renderer,part=>{
    part.traverse(mesh=>mesh.layers.enable(1))
    mask.apply(part)
  },base+'einheiten/'):null
  let terrain,animals,moored,plains=false,seed=0
  let generated,chart,width=100,climate=0
  const height=(x,z)=>generated?Math.max(0,terrainHeight(generated,x,z)):plains?plainsHeight(x,z,seed):0
  const flights=fighterLayer(height,colors,level=>kernel.fighter_stat(level,2),units)
  scene.add(flights.root)
  const eruptions=volcanoes(scene,mask,height)
  const siteRuins=ruins(scene,height),siteWrecks=wrecks(scene,32,mask),siteBodies=bodies(scene)
  function loadTerrain(settings){
    resourceChartDirty=true
    // An invite can omit map settings. Only the server knows which map
    // this room actually uses. Include only landscape objects in reflections.
    plains=settings.mapType==='plains'
    seed=settings.seed
    if(isGenerated(settings)){
      generated=settings
      width=worldSize(settings)
      mask.setWidth(width)
      scene.background.setRGB(.085,.116,.13,T.SRGBColorSpace)
      climate=kernel.terrain_climate()
      chart=reliefChart(map.width,width,(x,z)=>terrainHeight(settings,x,z),climate)
      camera.far=Math.max(360,2*width)
      camera.updateProjectionMatrix()
    }
    const first=scene.children.length
    terrain=buildTerrain(scene,settings)
    calmSeason()
    if(terrain.climate!==undefined)heavens=skyState(scene,sun,dome,{climate:terrain.climate,seed,lite})
    if(!plains&&!generated){
      animals=wildlife(scene)
      moored=[scene.getObjectByName('fishing-skiff'),scene.getObjectByName('mooring')]
    }
    for(const root of scene.children.slice(first)){
      root.traverse(node=>{if(node.name!=='river-surface')node.layers.enable(1)})
      mask.apply(root)
    }
  }
  const morale=moraleView(scene,height)
  const traces=fireEffects(scene,height),damage=damageEffects(scene,height)
  const sightMode=occlusion(forest.invalidate)
  const nodes=new Map(),center=new T.Vector3(),keys=new Set()
  let yaw=-.38,distance=38,game,selected=[]
  const ring=new T.Mesh(new T.RingGeometry(.92,1,48),new T.MeshBasicMaterial({color:0xffe09b,side:T.DoubleSide}))
  ring.rotation.x=-Math.PI/2;ring.position.y=.08
  const indicator=ring.clone()
  indicator.material=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide})
  indicator.visible=false
  scene.add(indicator)
  const flag=new T.Group()
  const pole=new T.Mesh(new T.CylinderGeometry(.026,.043,2.4,8),new T.MeshStandardMaterial({color:0x684627}))
  pole.position.y=1.2
  const pennant=new T.Mesh(new T.PlaneGeometry(.96,.58,8,2),new T.MeshStandardMaterial({color:0xf0c452,side:T.DoubleSide}))
  pennant.position.set(.48,2.1,0)
  flag.add(pole,pennant)
  flag.visible=false
  scene.add(flag)
  let flash=0
  function confirm(point,action){
    if(!Number.isFinite(point.x)||!Number.isFinite(point.z))return
    indicator.position.set(point.x,height(point.x,point.z)+.15,point.z)
    indicator.material.color.set(action==='attack'?0xe94227:action==='gather'?0x86d67b:0xffe6a1)
    flash=performance.now()
  }
  const health=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({depthTest:false}),4096)
  health.frustumCulled=false;health.renderOrder=8
  scene.add(health)
  const bar=new T.Object3D(),tint=new T.Color()
  const largeHall=type=>type==='airfield'||isWonder(type)||isShoreBuilding(type)||type==='barracks'||type==='archery'||type==='stable'||type==='siege'||type==='university'||type==='hospital'||type==='temple'
  function bars(){
    let i=0
    bar.quaternion.copy(camera.quaternion)
    const scale=distance*.021
    for(const e of animated){
      if(i+2>health.instanceMatrix.count)break
      if(e.owner<0||e.remembered||(!selected.includes(e.id)&&e.hp>=e.maxHp))continue
      const node=nodes.get(e.id)
      if(!node.parent)continue
      const {x,y,z}=node.position
      const width=(isDepot(e.type)||largeHall(e.type)?3.2:1.55)*scale
      const ratio=e.hp/e.maxHp
      bar.position.set(x,y+(node.userData.barHeight??(isWonder(e.type)?7:e.type==='airfield'?5.8:isDepot(e.type)?5.4:largeHall(e.type)||e.type==='house'?4.1:figureTypes.has(e.type)?(node.userData.rider?3.5:2.22):2.1)),z)
      bar.scale.set(width,.16*scale,1)
      bar.updateMatrix()
      health.setMatrixAt(i,bar.matrix);health.setColorAt(i++,tint.set(0x171d1c))
      bar.translateX(-width*(1-ratio)/2)
      bar.scale.set(width*ratio,.082*scale,1)
      bar.updateMatrix()
      health.setMatrixAt(i,bar.matrix);health.setColorAt(i++,tint.set(ratio<.25?0xdd4c22:colors[e.owner]))
    }
    health.count=i;health.instanceMatrix.needsUpdate=true
    if(health.instanceColor)health.instanceColor.needsUpdate=true
  }
  health.count=0
  // Keep the camera and interface responsive during a pause. The world
  // clock can interpolate at most one tick beyond the last received state.
  let recording=null
  function playbackTime(tick,speed){
    recording=tick===undefined?null:{time:tick*100,speed,at:performance.now()}
  }
  let sight
  // A discontinuous replay seek can turn a finished hall back into a
  // foundation. Recreate its scaffold and discard obsolete shots and poses.
  function removeNode(node){
    sightMode.remove(node)
    node.getObjectByName('ground-support')?.dispose()
    releaseRig(node)
    cells.remove(node)
  }
  const preloadSeen=new Set(),preloadQueue=[]
  let preloadHandle=null,preloadDone=0,preloadFailed=0
  const previewStyle=(type,epoch)=>type==='siege'?kernel.workshop_style(epoch):type==='town'||type==='capital'?townStyle(epoch):epochStyle(epoch)
  function nextEpochStyle(epoch){
    if(!Number.isFinite(epoch))return null
    return epoch<6?6:epoch<9?9:epoch<12?12:null
  }
  function stopPreload(){
    if(preloadHandle!==null){
      if(typeof cancelIdleCallback==='function')cancelIdleCallback(preloadHandle)
      else clearTimeout(preloadHandle)
      preloadHandle=null
    }
    preloadQueue.length=0
  }
  let staticReady=false,lastSelectedStatic=false
  function reset(){
    // Frames can run before the next room or replay snapshot arrives.
    game=undefined
    staticReady=false;lastSelectedStatic=false
    forest.invalidate()
    chartDirty=resourceChartDirty=true
    resources.length=animated.length=actors.length=0
    selected=[]
    stopPreload()
    nearby.reset()
    preloadSeen.clear()
    preloadDone=0;preloadFailed=0
    for(const node of nodes.values()){
      removeNode(node)
    }
    nodes.clear()
    flights.sync()
    siteRuins.reset()
    for(const mesh of circles){
      mesh.userData.groundRing?.dispose()
      delete mesh.userData.groundRing
      mesh.geometry=circleGeometry
      mesh.visible=false
    }
    siteWrecks.reset()
    siteBodies.reset()
    flash=0
  }
  function displayHeight(e,x,z){
    // Boat and shoal geometry uses local y=-.32 for the old river.
    if(generated&&['fish','boat'].includes(e.type))return .32
    return height(x,z)
  }
  function alignDock(node,point,progress=1){
    if(!generated)return dockPose(node,point.z,progress)
    dockPose(node,4.5,progress)
    node.getObjectByName('ground-support').place(generated,node,point)
  }
  // Shared geometry for spell range and visible disaster centres.
  const statusGeometry=new T.RingGeometry(.84,1,32).rotateX(-Math.PI/2)
  const circles=[],circleGeometry=new T.RingGeometry(.985,1,96).rotateX(-Math.PI/2)
  // Salt spray in three spiral bands, one shared geometry for all storms.
  const vortices=[]
  function vortex(){
    const coords=[]
    for(let i=0;i<1200;i++){
      const t=i/1200,a=17*t+i%3*2*Math.PI/3
      const r=.34+2.35*t+.19*Math.sin(i*37)
      coords.push(r*Math.cos(a),.12+1.85*(1-t)**3+.22*Math.sin(i*9),r*Math.sin(a))
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3))
    return new T.Points(geometry,new T.PointsMaterial({color:0xd9f7ff,size:.115,transparent:true,opacity:.63,depthWrite:false}))
  }
  function ranges(state,focus,viewer,activeEntities=state.entities){
    let active=0
    for(const f of state.disasters??[]){
      if(f.kind!=='hurricane')continue
      if(!vortices[active]){
        const spray=vortices[0]?.clone()??vortex()
        scene.add(spray)
        vortices.push(spray)
      }
      const spray=vortices[active++]
      spray.position.set(f.x,generated?0:-.32,f.z)
      spray.visible=true
    }
    for(;active<vortices.length;active++)vortices[active].visible=false
    let count=0
    function show(e,radius,color,geometry=circleGeometry){
      if(!circles[count]){
        const mesh=new T.Mesh(circleGeometry,new T.MeshBasicMaterial({transparent:true,opacity:.66,depthWrite:false,side:T.DoubleSide}))
        scene.add(mesh)
        mask.apply(mesh)
        circles.push(mesh)
      }
      const mesh=circles[count++]
      const surface=geometry===circleGeometry&&(e.type==='granary'||e.type==='hospital')
      mesh.geometry=surface?groundRing(mesh,geometry,e.x,e.z,radius,height):geometry
      mesh.visible=true
      mesh.material.color.setHex(color)
      mesh.position.set(e.x,height(e.x,e.z)+.065,e.z)
      mesh.scale.setScalar(radius)
    }
    if(kind==='farm'){
      for(const store of activeEntities)if(hasFieldSpace(activeEntities,store,viewer)){
        show(store,fieldMinimum(store,state.housing),0xea9966)
        show(store,fieldReach(store,state.housing),0xe2be69)
      }
    }
    if(focus&&!focus.buildLeft&&state.players[focus.owner]){
      const p=state.players[focus.owner]
      if(focus.type==='tower'&&focus.owner===viewer&&focus.hp>0&&!focus.planned&&fortSupported(state.forts))
        show(focus,towerRange(state.forts,fortRank(p),p),0xf3da9c)
      if(state.shipyard&&operationalDock(focus))show(focus,kernel.shipyard_radius(),0x75edda)
      if(state.faith>=8&&focus.type==='prophet'&&Object.hasOwn(patterns,kind)&&
         !(kind==='hurricane'&&hurricaneOf(state,focus))){
        for(const ward of activeEntities)if(activeTemple(ward))
          show(ward,templeRadius(ward.owner===focus.owner?p:null),0x69cfaa)
      }
      if(kind!=='farm'&&focus.type==='granary'&&focus.owner===viewer&&!focus.planned)
        show(focus,fieldReach(focus,state.housing),0xe2be69)
      if(focus.type==='hospital'&&focus.owner===viewer&&state.housing>=3&&!focus.planned)
        show(focus,kernel.care_radius(medicalRank(p,'healing'),true),0x87d9aa)
      if(focus.type==='temple')show(focus,templeRadius(p),0x69cfaa)
      if(specialist(focus.type))show(focus,faithRange(p,focus.type),0xf3da9c)
    }
    if(state.faith>=6)for(const e of activeEntities){
      if(e.affliction)show(e,.61,e.affliction.kind==='plague'?0xf193ff:0xffe249,statusGeometry)
    }
    const goal=state.mission?.camera
    if(goal)show(goal,goal.r,0xffd66c)
    for(const f of state.disasters??[])show(f,patterns[f.kind].radius,f.kind==='volcano'?0xff7834:f.kind==='hurricane'?0x92eef8:f.kind==='storm'?(state.faith>=3?0xff532e:0x9bd5ff):0xf6965a)
    for(;count<circles.length;count++)circles[count].visible=false
  }
  let woodsDirty=false,tickAt=0,crowded=false,chartDirty=true,resourceChartDirty=true
  // Only the local player receives their preset. Never infer hidden enemy bonuses.
  function schedulePreload(state,viewer,byId,source=animated){
    if(recording||viewer<0)return
    const epoch=state.players?.[viewer]?.epoch,standard=nextEpochStyle(epoch)
    if(!Number.isFinite(epoch)||epoch>=15)return
    for(const e of source){
      if(e.owner!==viewer||e.planned||!(e.hp>0)||!epochModelTypes.has(e.type))continue
      const target=e.type==='siege'?kernel.workshop_next(epoch):
        e.type==='town'||e.type==='capital'?nextTownPeriod(epoch):standard
      if(!target)continue
      const heritage=wardrobe(state.players[viewer]?.civilization)
      const key=[heritage,e.type,e.id,e.unit??'',e.level??0,e.housing??0,e.transport?1:0,e.warRaft?1:0,e.frigateLevel??0,e.ferryLevel??0,e.hunter?e.hunterLevel??0:-1,target].join(':')
      if(preloadSeen.has(key))continue
      preloadSeen.add(key)
      preloadQueue.push({heritage,e:{...e},gear:byId.get(e.unit)?.gear,epoch:target})
    }
    if(!preloadQueue.length||preloadHandle!==null)return
    const arm=()=>typeof requestIdleCallback==='function'
      ? requestIdleCallback(pump,{timeout:500})
      : setTimeout(pump,16)
    const pump=()=>{
      preloadHandle=null
      const job=preloadQueue.shift()
      if(!job)return
      try{
        const node=model(job.e,state,job.gear,job.epoch,job.heritage)
        if(node?.userData?.rider||node?.userData?.gear!==undefined)releaseRig(node)
        preloadDone++
      }catch(error){
        preloadFailed++
        console.warn('Epoch preload failed',error)
      }
      if(preloadQueue.length)preloadHandle=arm()
    }
    preloadHandle=arm()
  }
  function sync(state,ids,zones){
    const previous=game
    const advanced=game?.tick!==state.tick
    if(advanced)tickAt=performance.now()
    if(!terrain)loadTerrain(state.settings)
    game=state;selected=ids
    if(ghost&&epochModelTypes.has(kind)&&ghost.userData.previewStyle!==previewStyle(kind,state.players[owner]?.epoch))
      selectGhost()
    // At double speed the live server advances twice between broadcasts.
    // Playback sends individual steps and can jump to an unrelated frame.
    const stride=!recording&&state.settings.speed===2?2:1
    const continuous=!!previous&&state.tick===previous.tick+stride&&previous.winner==null&&state.winner==null
    const viewer=state.players?.findIndex(Boolean)??-1
    // A seat change can remove ships from the view without sinking them.
    const sameSeat=viewer>=0&&previous?.players?.findIndex(Boolean)===viewer
    if(!sameSeat||state.tick<previous.tick)siteWrecks.reset()
    flights.sync(state.aircraft,state.tick,continuous&&sameSeat,state.aviation===4)
    chartDirty=true
    // Light the visual footprint of verified contacts in partial terrain cells.
    // The authoritative exploration and target checks remain unchanged.
    const vision=state.vision
    const hasMemory=state.contactVision===1&&vision.includes('1')
    const collectCircles=width>=1024&&viewer>=0&&state.contactVision===1
    const viewerPlayer=collectCircles?game.players[viewer]:null
    const viewerExtra=collectCircles?sightBonus(viewerPlayer):0
    let illuminated
    const sightCircles=[]
    const singleId=ids.length===1?ids[0]:-1
    const selectedSet=ids.length>1?new Set(ids):null
    let focus=null,figureCount=0
    // Keep an identical resource sequence across live snapshots. New
    // models, fog changes, selection rings and removals invalidate batches.
    const hasSelectedStatic=ids.some(id=>{
      const n=nodes.get(id)
      return n&&(n.userData.type==='tree'||minerals.has(n.userData.type))
    })
    const patch=state.staticPatch
    const usePatch=Boolean(patch&&staticReady&&!hasMemory&&!hasSelectedStatic&&!lastSelectedStatic&&
      state.staticCount===resources.length+patch.added.length-patch.removed.length&&
      patch.added.length===0&&patch.removed.length===0&&
      patch.updated.every(e=>{
        const old=nodes.get(e.id)
        return old&&old.userData.type===e.type&&old.userData.owner===e.owner&&old.position.x===e.x&&old.position.z===e.z
      }))
    const entityLimit=usePatch?state.entities.length-state.staticCount:state.entities.length
    let resourceCount=usePatch?resources.length:0,resourcesChanged=false
    if(usePatch){
      for(const e of patch.updated)nodes.get(e.id).userData.hp=e.hp
    }
    animated.length=actors.length=0
    const {byId}=catalogue(game.settings.profile)
    yards=[]
    wearCell=null
    for(let ei=0;ei<entityLimit;ei++){
      const e=state.entities[ei]
      const id=e.id,type=e.type
      if(isBuilding(type)&&!e.planned&&!e.buildLeft&&!isFort(type)&&!isShoreBuilding(type)&&type!=='farm'&&type!=='airfield'){
        yards.push({id,owner:e.owner,x:e.x,z:e.z,r:Math.max(1.7,footprint(e)),angle:siteYaw(e.siteTurn)})
      }
      if(id===singleId)focus=e
      const resource=type==='tree'||minerals.has(type)
      const cached=resource?resources[resourceCount]:undefined
      const old=cached&&cached.userData.id===id?cached:nodes.get(id)
      if(resource&&old&&old.userData.type===type&&old.userData.owner===e.owner&&old.position.x===e.x&&old.position.z===e.z){
        const mark=old.userData.ring??old.children.at(-1)
        const isSel=selectedSet?selectedSet.has(id):id===singleId
        if(cached!==old||mark.visible!==isSel){
          resourcesChanged=true
          resources[resourceCount]=old
          mark.visible=isSel
        }
        resourceCount++
        old.userData.hp=e.hp
        if(hasMemory&&!e.remembered&&!e.planned){
          const i=kernel.vision_index(e.x,e.z,width)
          if(vision[i]==='1'){illuminated??=vision.split('');illuminated[i]='2'}
        }
        continue
      }
      if(e.wonderContact){
        illuminated??=vision.split('')
        const index=kernel.vision_index(e.x,e.z,width)
        const reach=Math.ceil((footprint(e)+1)*100/width)
        const col=index%100,row=Math.floor(index/100)
        for(let y=Math.max(0,row-reach);y<=Math.min(99,row+reach);y++)
          for(let x=Math.max(0,col-reach);x<=Math.min(99,col+reach);x++)
            if((x-col)**2+(y-row)**2<=reach**2)illuminated[y*100+x]='2'
      }else if(hasMemory&&!e.remembered&&!e.planned){
        const i=kernel.vision_index(e.x,e.z,width)
        if(vision[i]==='1'){illuminated??=vision.split('');illuminated[i]='2'}
      }
      if(collectCircles&&e.owner===viewer&&e.hp>0&&!e.planned&&!e.remembered)
        sightCircles.push(e.x,e.z,entitySight(e,viewerExtra,game.forts,viewerPlayer,game.tick))
      if(!resource&&(specialist(type)||type==='soldier'||type==='villager'))figureCount++
      const level=modelLevel(e)
      const moved=resource&&old&&(old.position.x!==e.x||old.position.z!==e.z)
      const rebuild=moved||needsModelRebuild(old,e,level)
      const epoch=epochModelTypes.has(type)?(state.players?.[e.owner]?.epoch??e.epoch??3):undefined
      const heritage=(type==='villager'||type==='soldier'||specialist(type))?wardrobe(state.players?.[e.owner]?.civilization):0
      if(rebuild||type==='navalYard'&&!!old?.userData.oceanYard!==(state.submarines===4)||old?.userData.heritage!==heritage||(epoch!==undefined&&old?.userData.epoch!==epoch)||old&&assets?.arrived(old,e,epoch,state)){
        const animal=type==='deer'||type==='carcass'
        const node=animal?deer(type==='carcass',generated?.terrainVersion>=7?climate:0):
          model(e,state,byId.get(e.unit)?.gear,epoch??state.players?.[e.owner]?.epoch??3,heritage,climate)
        if(type==='boat')node.rotation.y=e.facing??Math.PI/2
        if(animal)node.rotation.y=e.facing??id*2.4
        node.userData.heritage=heritage
        node.userData.owner=e.owner
        node.userData.type=type
        node.userData.unit=e.unit
        node.userData.level=level
        node.userData.housing=e.housing
        if(e.housing&&node.userData.townPeriod===undefined)node.userData.barHeight=(node.userData.sinkDepth??constructionDepth(type,e.housing))+.4
        if(epoch!==undefined)node.userData.epoch=epoch
        if(type==='boat')Object.assign(node.userData,{transport:!!e.transport,warRaft:!!e.warRaft})
        node.userData.facing=old?.userData.facing??0
        if(old){removeNode(old);node.rotation.copy(old.rotation)}
        // Keep the interpolated position through a mid-voyage refit.
        if(old&&continuous&&type==='boat'&&old.userData.type==='boat')node.position.copy(old.position)
        else node.position.set(e.x,displayHeight(e,e.x,e.z),e.z)
        if(type==='carcass'&&old?.userData.type==='deer'&&continuous&&sameSeat&&
          e.born>previous.tick&&e.born<=state.tick)beginDeerFall(node,old,state.tick)
        node.userData.id=id
        if(generated&&isBuilding(type)){
          const base=supports(type,undefined,state.aviation,e.arena,e.housing)
          node.add(base)
          base.place(generated,node,e)
        }
        if(e.buildLeft){
          const frame=scaffold(type,e.arena,e.housing)
          frame.name='scaffold'
          node.add(frame)
        }
        node.traverse(part=>part.layers.enable(1))
        const mark=ring.clone()
        if(type==='boat'||type==='fish')mark.position.y=-.265
        if(node.userData.markerZ)mark.position.z=node.userData.markerZ
        mark.scale.setScalar(node.userData.mountRadius??(isWonder(type)?5:e.frigateLevel>=2||e.ferryLevel||e.hunter?1.95:type==='boat'?1.43:type==='fish'?1.18:isShoreBuilding(type)?2.15:isDepot(type)?4:type==='town'||type==='capital'?3.2:largeHall(type)?3:type==='farm'||type==='granary'||type==='house'?2:e.owner<0?1.5:.68))
        if(e.ocean)mark.scale.set(2,kernel.hunter_bow(level)+.35,1)
        if(e.arena||e.housing||type==='barracks'||type==='archery'||type==='hospital'||type==='temple'||type==='university'||type==='granary'||type==='farm')mark.scale.setScalar(footprint(e))
        if(type==='airfield'&&state.aviation>=2)markAirfield(mark,state.aviation)
        node.userData.ring=mark
        if(heavens&&isBuilding(type))snowy(node)
        node.add(mark);mask.apply(node);scene.add(node);nodes.set(id,node)
        if(resource){
          fixResourcePose(node)
          if(width>=448)cells.add(node)
        }
        if(isBuilding(type)||type==="tree")sightMode.add(node)
      }
      const node=nodes.get(id)
      if(resource){
        resourcesChanged=true
        resources[resourceCount++]=node
      }else{
        animated.push(e)
        actors.push(node)
      }
      if(advanced&&state.liveRate&&!recording&&continuous){
        node.userData.fromX=node.position.x
        node.userData.fromZ=node.position.z
      }
      node.userData.planned=!!e.planned
      node.userData.buildLeft=e.buildLeft
      node.userData.hp=e.hp
      if(e.type==='boat'){
        if(e.frigateLevel>=5)syncWatch(node.children[0],e,state.tick,
          continuous&&viewer===previous.players?.findIndex(Boolean))
        if(e.hunter){
          const {boatX,boatZ}=node.userData
          node.userData.underway=continuous&&boatX!==undefined&&(boatX!==e.x||boatZ!==e.z)
        }
        node.userData.boatX=e.x
        node.userData.boatZ=e.z
        node.userData.boatFacing=e.facing??node.rotation.y
      }
      if(figureTypes.has(e.type)){
        node.userData.unitX=e.x
        node.userData.unitZ=e.z
      }
      if(e.type==='deer')deerSample(node,e,state.tick,continuous&&sameSeat)
      if(node.userData.poseTower){
        let distance=2.3
        node.userData.bridgeYaw=undefined
        node.userData.bridgeSeek=recording&&!continuous
        for(const wall of state.entities){
          if(wall.type!=='wall'||wall.buildLeft||wall.planned||wall.remembered)continue
          const d=Math.hypot(wall.x-e.x,wall.z-e.z)
          if(d>=distance)continue
          distance=d
          node.userData.bridgeYaw=Math.atan2(wall.x-e.x,wall.z-e.z)
        }
      }
      const weapon=e.unit&&byId.get(e.unit)
      const shotPose=weapon?.gear==='bow'||e.unit==='persian-cavalry'||e.unit==='carabineer'||e.unit==='dragoon'
      if(recording&&!continuous&&(shotPose||e.hunter||node.userData.poseRam||node.userData.poseLauncher||node.userData.poseGun)){
        delete node.userData.shot
        delete node.userData.shotCycle
      }
      const launched=e.shot?.tick===state.tick&&node.userData.shot?.tick!==state.tick
      if(launched)node.userData.shot={...e.shot,time:recording?.time??performance.now()}
      if(node.userData.poseRam||node.userData.poseLauncher||node.userData.poseGun){
        const age=e.cooldown>0?kernel.reload_ticks(weapon.interval)-e.cooldown:
          state.tick-(node.userData.shot?.tick??-Infinity)
        node.userData.impactTick=state.tick-age
      }
      if(shotPose&&(launched||recording&&e.cooldown>0)){
        // A seek can land between shots. Own cooldown reconstructs the
        // pose only. Never create an unconfirmed projectile or read enemy orders.
        const ticks=kernel.reload_ticks(weapon.interval)
        const tickMs=100/(recording?1:(state.settings.speed??1)*(state.liveRate??1))
        const elapsed=launched?0:Math.max(0,ticks-e.cooldown)
        const now=launched?node.userData.shot.time:recording.time
        node.userData.shotCycle={time:now-elapsed*tickMs,cycle:ticks*tickMs}
      }
      node.children.at(-1).visible=ids.includes(e.id)
      const frame=node.children.at(-2)
      if(frame?.name==='scaffold'){
        frame.visible=!!e.buildLeft
        frame.children[1].visible=!e.planned&&e.type!=='farm'&&e.buildLeft>e.buildTotal*.12
      }
      if(isBuilding(type)&&!isShoreBuilding(type))node.rotation.y=siteYaw(e.siteTurn)
      if(isShoreBuilding(e.type)){
        alignDock(node,e,e.planned?0:e.buildLeft?1-e.buildLeft/e.buildTotal:1)
      }else if(e.type==='airfield'){
        node.rotation.y=e.runway?.yaw??0
        airfieldProgress(node,e.planned?0:e.buildLeft?1-e.buildLeft/e.buildTotal:1)
      }else if(e.type==='stable'&&!e.housing&&!node.userData.external){
        stableProgress(node,e.planned?0:e.buildLeft?1-e.buildLeft/e.buildTotal:1)
      }else if(!node.userData.external&&(e.type==='university'||e.type==='siege'&&!e.housing)){
        const progress=e.buildLeft?1-e.buildLeft/e.buildTotal:1
        for(const child of node.children){
          const phase=child.userData.phase
          if(phase===undefined)continue
          // Raise the stepped foundation, portico and pitched roof in order.
          const start=[0,.14,.77][phase],end=[.14,.77,1][phase]
          const fraction=T.MathUtils.smoothstep(progress,start,end)
          child.userData.planned=!!e.planned
          child.visible=!e.planned&&fraction>0&&!child.userData.omitted
          child.scale.y=fraction
          child.position.y=[0,.36,node.userData.roofBase??2.7][phase]*(1-fraction)
        }
      }else if(isFort(e.type)){
        const facing=fortFacing(e.type,e,state.entities,e.siteTurn?siteYaw(e.siteTurn):node.userData.facing??node.rotation.y)
        node.userData.facing=facing
        node.rotation.y=facing
        if(e.type==='wall')fitWall(node,e,state.entities,e.owner)
        fortProgress(node,e.planned?0:e.buildLeft?1-e.buildLeft/e.buildTotal:1)
      }else if(isWonder(e.type)){
        wonderProgress(node,e.planned?0:e.buildLeft?1-e.buildLeft/e.buildTotal:1)
      }else if(node.userData.sinkDepth||e.housing||e.type==='farm'||e.type==='granary'||e.type==='house'||e.type==='hospital'||e.type==='temple'){
        const depth=Math.max(node.userData.sinkDepth??0,constructionDepth(e.type,e.housing))
        for(const child of node.children){
          if(child.name==='ground-support'||child===frame&&frame.name==='scaffold'||child===node.children.at(-1))continue
          if(child.userData.baseHeight===undefined)child.userData.baseHeight=child.position.y
          child.position.y=child.userData.baseHeight-(e.buildLeft?depth*e.buildLeft/e.buildTotal:0)
        }
      }else if(e.buildLeft!=null){
        const hall=node.children[0]
        hall.position.y=e.buildLeft?-3.8*e.buildLeft/e.buildTotal:0
        hall.getObjectByName("Reed").visible=!e.buildLeft||e.buildLeft<e.buildTotal*.3
        node.children[1].visible=!e.buildLeft
      }
    }
    if(resourcesChanged||resources.length!==resourceCount){
      resources.length=resourceCount
      woodsDirty=true
      forest.invalidate()
      resourceChartDirty=true
    }
    resources.length=resourceCount
    if(!usePatch)staticReady=state.staticCount===resources.length
    lastSelectedStatic=hasSelectedStatic
    // Hysteresis prevents whole armies switching detail on a single loss.
    const wasCrowded=crowded
    crowded=figureCount>(crowded?400:500)
    if(wasCrowded&&!crowded){
      nearby.reset()
      for(const node of actors){
        if((node.userData.rider??node).userData.bonesAuto===false)setBoneAutoUpdate(node,true)
      }
    }
    morale.sync(animated,ids,zones)
    const rally=focus?.rally
    // Draw the selected building's own range, excluding shared team vision.
    ranges(state,focus,viewer,animated)
    const mounted=focus&&focus.owner===viewer&&reconSight(focus,game.players[viewer],game.tick)
    if(focus&&game.players[focus.owner]&&(isBuilding(focus.type)||mounted)&&focus.hp>0&&!focus.planned){
      const {x,z,owner}=focus,r=entitySight(focus,sightBonus(game.players[owner]),game.forts,owner===viewer?game.players[owner]:undefined,game.tick)
      const exact=state.contactVision===1
      if(!sight||sight.exact!==exact||sight.width!==width||sight.x!==x||sight.z!==z||sight.r!==r){
        const path=new Path2D()
        if(exact)path.arc(86+x*172/width,86+z*172/width,r*172/width,0,Math.PI*2)
        else for(const [col,row] of sightOutline(x,z,r,width))path.lineTo(col*172/100,row*172/100)
        path.closePath()
        sight={x,z,r,path,width,exact}
      }
    }else sight=null
    flag.visible=!!rally
    if(rally)flag.position.set(rally.x,height(rally.x,rally.z),rally.z)
    mask.update(illuminated?.join('')??vision,sightCircles,width)
    if(moored){
      const occupied=animated.some(e=>
        (isShoreBuilding(e.type)||e.type==='boat'||e.type==='fish')&&e.z>0&&Math.abs(e.x+11.2)<4.2)
      for(const prop of moored)prop.visible=!occupied
    }
    // Every entity now has a node. With unique server IDs, only a larger
    // map can contain vanished contacts, even after simultaneous additions.
    const live=nodes.size>state.entities.length
      ?new Set((usePatch?animated:state.entities).map(e=>e.id)):null
    if(live)for(const [id,n] of nodes){
      if(usePatch&&(n.userData.type==='tree'||minerals.has(n.userData.type)))continue
      if(live.has(id))continue
      const {type,planned,buildLeft,hp,owner}=n.userData
      let fallen=false
      if(figureTypes.has(type)&&hp>0&&continuous&&!state.players?.[owner]?.resigned){
        const x=n.userData.unitX,z=n.userData.unitZ
        const known=owner===viewer||fullyVisible(state.vision,x,z,worldSize(state.settings))&&
          (state.players.length===2||state.entities.some(e=>e.owner===owner&&!e.remembered&&e.hp>0))
        const boarded=state.entities.some(e=>e.passengers?.some(p=>p.id===id))
        const nearBoat=state.entities.some(e=>(e.type==='boat'||e.owner!==viewer&&(e.unit==='siege-tower'||e.unit==='heavy-siege-tower'))&&e.hp>0&&Math.hypot(e.x-x,e.z-z)<=6.5)
        // A villager can disappear into a depot in one command, even
        // before its staffing order reaches the next broadcast. Foreign
        // contacts expose neither staff counts nor private orders.
        const staffing=e=>e.owner===owner&&Object.hasOwn(civic,e.type)&&
          Math.hypot(e.x-x,e.z-z)<=footprint(e)+.7+stride*kernel.foot_step(.432,state.footPace)
        const staffed=type==='villager'&&(previous.entities.some(staffing)||state.entities.some(staffing))
        // A foundation may push its owner's figures beyond our vision.
        const displaced=owner!==viewer&&state.entities.some(e=>e.owner===owner&&
          e.buildLeft&&!e.planned&&isBuilding(e.type)&&e.type!=='farm'&&
          Math.hypot(e.x-x,e.z-z)<=footprint(e)+.35+stride)
        if(known&&!staffed&&!displaced&&!boarded&&!nearBoat&&!nearWater(state.settings,x,z)){
          sightMode.remove(n)
          setBoneAutoUpdate(n,true)
          const skin=(n.userData.rider??n).children.find(part=>part.isSkinnedMesh)
          if(skin)skin.visible=true
          if(skin?.userData.extra)skin.userData.extra.visible=true
          const mark=n.children.at(-1)
          if(mark)mark.visible=false
          siteBodies.add(n)
          nodes.delete(id)
          fallen=true
        }
      }
      if(fallen)continue
      if(hasRuin(type)&&!planned&&!buildLeft&&hp>0)
        siteRuins.add({id,type,arena:type==='colosseum'?n.userData.level:undefined,housing:n.userData.housing,epoch:n.userData.epoch??(owner>=0?state.players?.[owner]?.epoch:undefined),aviation:state.aviation,x:n.position.x,z:n.position.z,angle:n.rotation.y,facing:isFort(type)?n.userData.facing:undefined})
      if(type==='boat'&&hp>0&&sameSeat&&continuous&&!state.players?.[owner]?.resigned){
        const x=n.userData.boatX,z=n.userData.boatZ
        // With more than two seats a resignation need not end the game.
        // Foreign player data is private. Require a remaining live contact.
        // Losing sonar contact is possible even in fully visible water.
        const known=owner===viewer||!n.userData.hunter&&fullyVisible(state.vision,x,z,worldSize(state.settings))&&
          (state.players.length===2||state.entities.some(e=>e.owner===owner&&!e.remembered&&e.hp>0))
        if(known)siteWrecks.add({id,ocean:n.userData.ocean,transport:n.userData.transport,warRaft:n.userData.warRaft,hunter:n.userData.hunter,level:n.userData.level,
          x,z,y:n.position.y,facing:n.userData.boatFacing})
      }
      removeNode(n);nodes.delete(id)
    }
    if(viewer>=0)schedulePreload(state,viewer,byId)
  }
  const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0)
  const ghostMaterial=new T.MeshBasicMaterial({transparent:true,opacity:.48,depthWrite:false})
  const ghosts=new Map(),cursor=new T.Vector2()
  let ghost,kind,owner,onValidAim,overMap=false
  const sections=[]
  let runwayStart,turn=0
  function siteTurn(value){
    if(value!==undefined)turn=value
    return turn
  }
  function runwayAnchor(point){runwayStart=point}
  let wallStart
  function wallAnchor(point){
    wallStart=point
    for(const section of sections)section.visible=false
  }
  const landing=landingView(scene,height)
  let dockReport,dockLimited=false
  function reportBerth(limited){
    if(dockLimited===limited)return
    dockLimited=limited
    dockReport?.(limited)
  }
  function preview(type,player,report){
    turn=0
    dockReport=type==='dock'?report:undefined
    dockLimited=false
    landing.reset(type==='landing'?report:undefined)
    onValidAim=Object.hasOwn(patterns,type)?report:undefined
    wallAnchor(null)
    runwayAnchor(null)
    morale.preview(type)
    if(ghost)ghost.visible=false
    kind=type
    owner=player
    ghost=null
    if(kind!=='town'&&!Object.hasOwn(buildings,kind))return
    selectGhost()
  }
  function selectGhost(){
    const epoch=epochModelTypes.has(kind)?game?.players?.[owner]?.epoch??3:undefined
    const style=epoch===undefined?undefined:previewStyle(kind,epoch)
    const player=owner
    if(ghost)ghost.visible=false
    if(kind==='wall'&&sections.length&&sections[0].userData.previewStyle!==style){
      for(const segment of sections)scene.remove(segment)
      sections.length=0
    }
    const arena=arenaVersion(kind,game.wonders)
    const housing=housingVersion(kind,game.housing)
    const ocean=kind==='navalYard'&&game.submarines===4
    const key=arena||housing||ocean?kind+':continental:'+style:kind==='airfield'?kind+':'+game.aviation+':'+style:style===undefined?kind:kind+':'+style
    if(!ghosts.has(key)){
      const sample=model({type:kind,owner:player,id:0,level:0,arena,housing},game,undefined,epoch??3)
      sample.traverse(n=>{
        if(!n.isMesh)return
        n.material=ghostMaterial
        n.castShadow=n.receiveShadow=false
        n.renderOrder=2
      })
      if(generated)sample.add(supports(kind,ghostMaterial,game.aviation,arena,housing))
      const circle=ring.clone()
      circle.material=ghostMaterial
      circle.scale.setScalar(footprint({type:kind,owner:player,arena,housing}))
      if(kind==='airfield'&&game.aviation>=2)markAirfield(circle,game.aviation)
      sample.add(circle)
      if(ocean){
        const basin=new T.Mesh(circleGeometry,ghostMaterial)
        basin.renderOrder=3
        basin.name='turning-basin'
        basin.scale.setScalar(kernel.ocean_turn_radius())
        sample.add(basin)
      }
      scene.add(sample)
      if(style!==undefined)sample.userData.previewStyle=style
      ghosts.set(key,sample)
    }
    ghost=ghosts.get(key)
  }
  canvas.addEventListener('pointermove',e=>{
    overMap=true
    cursor.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
  })
  canvas.addEventListener('pointerleave',()=>{overMap=false})
  const sitePoint=new T.Vector3()
  function terrainHit(point){
    if(generated)return surfaceHit(ray.ray,point,width/2,height,generated.terrainVersion>=7?130:20)
    plane.constant=0
    if(!ray.ray.intersectPlane(plane,point))return null
    if(plains)for(let i=0;i<3;i++){
      plane.constant=-height(T.MathUtils.clamp(point.x,-50,50),T.MathUtils.clamp(point.z,-50,50))
      if(!ray.ray.intersectPlane(plane,point))return null
    }
    return point
  }
  // Draw only from public contacts and the current player’s research.
  const targetRing=new T.Mesh(new T.RingGeometry(.96,1,96).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({transparent:true,opacity:.85,depthTest:false,depthWrite:false,side:T.DoubleSide}))
  targetRing.renderOrder=10
  targetRing.visible=false
  scene.add(targetRing)
  function drawPreview(){
    targetRing.visible=false
    if(kind==='landing'){
      ray.setFromCamera(cursor,camera)
      const ship=game.entities.find(e=>e.id===selected[0]&&e.owner===owner&&e.passengers?.length)
      landing.draw(game,ship,overMap&&terrainHit(sitePoint))
      return
    }
    if(overMap&&Object.hasOwn(patterns,kind)){
      ray.setFromCamera(cursor,camera)
      if(!terrainHit(sitePoint))return
      const caster=game.entities.find(e=>e.id===selected[0]&&e.owner===owner)
      let point=sitePoint
      if(targetedSpell(game,kind)){
        const hit=pick((cursor.x+1)*innerWidth/2,(1-cursor.y)*innerHeight/2)
        point=game.entities.find(e=>e.id===hit.id)
        if(point)sitePoint.set(point.x,height(point.x,point.z),point.z)
      }
      targetRing.visible=true
      targetRing.position.copy(sitePoint)
      targetRing.scale.setScalar(patterns[kind].radius)
      const valid=invocationTarget(game,caster,point,kind)
      targetRing.material.color.setHex(valid?0x80e4c4:0xff744e)
      if(valid&&onValidAim){
        onValidAim()
        onValidAim=undefined
      }
      return
    }
    if(!ghost)return
    for(const section of sections)section.visible=false
    ray.setFromCamera(cursor,camera)
    ghost.visible=overMap&&!!terrainHit(sitePoint)
    if(!ghost.visible){reportBerth(false);return}
    const runway=kind==='airfield'?runwaySite(runwayStart??sitePoint,sitePoint,turn):null
    if(runway&&runwayStart)sitePoint.copy(runwayStart)
    const plot=runway??(turn&&!wallStart?{x:sitePoint.x,z:sitePoint.z,siteTurn:turn}:sitePoint)
    if(!isShoreBuilding(kind))ghost.rotation.y=runway?.runway?.yaw??siteYaw(turn)
    ghost.position.copy(sitePoint)
    if(isShoreBuilding(kind))alignDock(ghost,sitePoint)
    else if(generated)ghost.getObjectByName('ground-support').place(generated,ghost,plot)
    const points=wallStart?wallLine(wallStart,sitePoint):[plot]
    const facing=wallStart?lineFacing(wallStart,sitePoint):0
    if(isFort(kind)){
      ghost.rotation.y=wallStart?facing:
        fortFacing(kind,{type:kind,owner,x:sitePoint.x,z:sitePoint.z},game.entities,siteYaw(turn))
    }
    if(kind==='wall')fitWall(ghost,sitePoint,game.entities,owner,points)
    for(let i=0;i<points.length-1;i++){
      if(!sections[i]){
        sections[i]=ghost.clone()
        if(generated){
          sections[i].remove(sections[i].getObjectByName('ground-support'))
          sections[i].add(supports('wall',ghostMaterial))
        }
        scene.add(sections[i])
      }
      const {x,z}=points[i]
      sections[i].visible=true
      sections[i].position.set(x,height(x,z),z)
      sections[i].rotation.y=facing
      fitWall(sections[i],points[i],game.entities,owner,points)
      if(generated)sections[i].getObjectByName('ground-support').place(generated,sections[i],points[i])
    }
    const basin=ghost.getObjectByName('turning-basin')
    if(basin){
      const berth=oceanBerth(game,owner,sitePoint)
      basin.visible=!!berth
      if(berth)ghost.worldToLocal(basin.position.set(berth.x,.08,berth.z))
    }
    const blocked=!!basin&&!basin.visible||!points.length||points.some(point=>checkSite(game.entities,owner,kind,point,game.settings,Infinity,game.aviation,game.wonders,game.housing).error)||
      Object.entries(metalPrice(game.players[owner],buildPrice(kind,game.players[owner],game.forts))).some(([key,n])=>game.players[owner][key]<n*points.length)
    const limited=kind==='dock'&&!blocked&&lacksMotorBerth(game,sitePoint,owner)
    reportBerth(limited)
    const warning=limited||kind==='house'&&!morale.contributes(sitePoint)
    ghostMaterial.color.setHex(blocked?0xe7774d:warning?0xf0c267:0x9fe5ab)
  }
  function ground(x,y){
    ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera)
    return terrainHit(new T.Vector3())
  }
  const pickSphere=new T.Sphere()
  const foot=new T.Vector3(),head=new T.Vector3(),nearest=new T.Vector3()
  // Keep standing figures easy to select, including the space between
  // animated limbs. Real geometry and terrain occlusion always take priority.
  function nearbyFigure(limit){
    let best=.35**2,unit
    for(const n of nodes.values()){
      if(!n.parent||!n.visible||!figureTypes.has(n.userData.type))continue
      foot.copy(n.position)
      foot.y+=.17
      head.copy(foot)
      head.y+=n.userData.rider?2.54:1.57
      const d=ray.ray.distanceSqToSegment(foot,head,nearest)
      if(d<best&&nearest.distanceTo(ray.ray.origin)<=limit){
        best=d
        unit=n
      }
    }
    return unit
  }
  function pick(x,y){
    const point=ground(x,y)
    // A ridge in front of a unit must also occlude its selection target.
    const limit=generated&&point?ray.ray.origin.distanceTo(point)+.08:Infinity
    for(const n of nodes.values()){
      if(!n.parent)continue
      const target=n.userData.rider??n
      if(target.userData.bonesAuto===false){
        // Include rider height, root rotation and non-uniform figure scale.
        const skin=n.userData.skin
        pickSphere.copy(skin.boundingSphere).applyMatrix4(skin.matrixWorld)
        if(ray.ray.intersectsSphere(pickSphere)){
          setBoneAutoUpdate(n,true)
          target.updateWorldMatrix(true,false)
          target.updateMatrixWorld(true)
          setBoneAutoUpdate(n,false)
        }
      }
    }
    const hit=sightMode.pick(ray.intersectObjects([...nodes.values()].filter(n=>n.parent),true),limit)??nearbyFigure(limit)
    // A foundation or open practice yard can be empty under the cursor.
    const yard=!hit&&point&&game?.entities.find(e=>
      (e.buildLeft||e.housing||e.type==='airfield'||e.type==='archery'||e.type==='stable'||e.type==='siege'||e.type==='university'||e.type==='hospital'||e.type==='temple')&&Math.hypot(point.x-e.x,point.z-e.z)<(e.housing?footprint(e):1.6))
    // The individual fish surface between ripples. Use the complete
    // shoal footprint on the actual water plane for reliable targeting.
    let shoal
    if(!hit&&!yard&&point&&!plains&&(generated?point.y<.01:Math.abs(point.z)<4)){
      plane.constant=generated?0:.32
      const surface=ray.ray.intersectPlane(plane,new T.Vector3())
      if(surface)shoal=game?.entities.find(e=>e.type==='fish'&&Math.hypot(surface.x-e.x,surface.z-e.z)<1.12)
    }
    return {x:point?.x,z:point?.z,id:hit?.userData.id??yard?.id??shoal?.id}
  }
  function rectangle(x,y,u,v,player){
    return game.entities.filter(e=>{
      if(e.owner!==player||!('order'in e))return false
      const p=new T.Vector3(e.x,height(e.x,e.z)+1,e.z).project(camera)
      if(p.z< -1||p.z>1)return false
      const a=(1+p.x)*innerWidth/2,b=(1-p.y)*innerHeight/2
      return (x-a)*(u-a)<=0&&(y-b)*(v-b)<=0
    }).map(e=>e.id)
  }
  const overlay=map.getContext('2d')
  const layer=document.createElement('canvas')
  layer.width=layer.height=172
  const ctx=layer.getContext('2d')
  const resourceLayer=document.createElement('canvas')
  resourceLayer.width=resourceLayer.height=172
  const rctx=resourceLayer.getContext('2d')
  function drawResourcesChart(scale){
    rctx.fillStyle='#484b33';rctx.fillRect(0,0,172,172)
    if(chart)rctx.drawImage(chart,0,0)
    else if(!plains){
      rctx.fillStyle='#497174';rctx.fillRect(0,79,172,14)
      rctx.fillStyle='#aa9366';rctx.fillRect(78,79,16,14)
    }
    rctx.fillStyle='#aaa57b'
    let selectedResource=null
    for(let i=0;i<resources.length;i++){
      const node=resources[i]
      if(node.userData.ring?.visible){
        (selectedResource??=[]).push(node)
        continue
      }
      rctx.fillRect(86+node.position.x*scale-1.5,86+node.position.z*scale-1.5,3,3)
    }
    if(selectedResource){
      rctx.fillStyle='white'
      for(const node of selectedResource)
        rctx.fillRect(86+node.position.x*scale-1.5,86+node.position.z*scale-1.5,3,3)
    }
  }
  function drawChart(){
    const scale=172/width
    if(resourceChartDirty){drawResourcesChart(scale);resourceChartDirty=false}
    ctx.drawImage(resourceLayer,0,0)
    for(const e of animated){
      ctx.fillStyle=selected.includes(e.id)?'white':e.owner<0?'#aaa57b':'#'+colors[e.owner].toString(16).padStart(6,'0')
      const w=isDepot(e.type)?7:e.owner<0?3:4
      ctx.fillRect(86+e.x*scale-w/2,86+e.z*scale-w/2,w,w)
    }
    ctx.drawImage(mask.chart,0,0,172,172)
    const goal=game.mission?.camera
    if(goal){
      ctx.beginPath()
      ctx.arc(86+goal.x*scale,86+goal.z*scale,Math.max(3,goal.r*scale),0,2*Math.PI)
      ctx.strokeStyle='#ffda65'
      ctx.stroke()
    }
    if(sight){
      ctx.strokeStyle='#ffe3a7d9'
      ctx.stroke(sight.path)
    }
  }
  const flares=new Map()
  function flare({player,x,z}){
    flares.set(player,{x,z,start:performance.now()})
  }
  function minimap(){
    if(chartDirty){drawChart();chartDirty=false}
    overlay.drawImage(layer,0,0)
    overlay.strokeStyle='#fff9'
    const span=distance*100/width,scale=172/width
    overlay.strokeRect(86+center.x*scale-span*.8,86+center.z*scale-span*.6,span*1.6,span*1.2)
    if(!flares.size)return
    overlay.save()
    const now=performance.now()
    for(const [seat,marker] of flares){
      const age=now-marker.start
      if(age>=4000){flares.delete(seat);continue}
      const x=86+marker.x*scale,z=86+marker.z*scale
      const ring=4+12*(age%1000)/1000
      overlay.globalAlpha=Math.min(1,(4000-age)/500)
      overlay.beginPath()
      overlay.arc(x,z,ring,0,Math.PI*2)
      overlay.lineWidth=4
      overlay.strokeStyle='#251906'
      overlay.stroke()
      overlay.lineWidth=2
      overlay.strokeStyle='#ffda65'
      overlay.stroke()
      overlay.fillStyle='#fff9cc'
      overlay.fillRect(x-2,z-2,4,4)
    }
    overlay.restore()
  }
  const inputBlocked=()=>recovering||contextLost()
  // Capture before the minimap handlers for signals, landing and orders.
  for(const type of ['click','contextmenu'])map.addEventListener(type,e=>{
    if(!inputBlocked())return
    e.preventDefault()
    e.stopImmediatePropagation()
  },true)
  map.onclick=e=>{
    const {x,z}=minimapPoint(e,width)
    center.set(x,0,z)
  }
  canvas.onwheel=e=>{
    if(inputBlocked()||e.ctrlKey||e.metaKey||e.altKey)return
    distance=T.MathUtils.clamp(distance*Math.exp(e.deltaY*.001),7,width)
  }
  window.addEventListener('keydown',e=>{
    if(inputBlocked()||document.querySelector('dialog[open]'))return
    const code=gameKey(e)
    if(!code||!['up','down','left','right','turnLeft','turnRight'].some(action=>bindings[action]===code))return
    e.preventDefault()
    keys.add(code)
  })
  const clearKeys=()=>keys.clear()
  window.addEventListener('focusin',clearKeys)
  window.addEventListener('keyup',e=>{
    keys.delete(keyCode(e))
    if(e.code==='KeyG'||e.key==='Alt')keys.delete('Alt+KeyG')
  },true)
  window.addEventListener('blur',clearKeys)
  document.addEventListener('visibilitychange',clearKeys)
  canvas.addEventListener('webglcontextlost',clearKeys)
  function resize(){
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
    renderer.setPixelRatio(lite?.65:1);renderer.setSize(innerWidth,innerHeight,false)
  }
  resize();window.onresize=resize
  const frustum=new T.Frustum(),projection=new T.Matrix4()
  // Include the full rig and shadows cast just inside the frame.
  const extent=new T.Sphere(new T.Vector3(),5.5)
  let last=performance.now(),lift=0
  let frameStart,rendered=0,reportRate
  renderer.setAnimationLoop(ms=>{
    if(!terrain||contextLost())return
    measure?.('camera',renderer)
    const dt=Math.min(.1,(ms-last)/1000);last=ms
    const world=recording?recording.time+T.MathUtils.clamp((ms-recording.at)*recording.speed,0,100):ms
    const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
    yaw+=axis(bindings.turnRight,bindings.turnLeft)*dt*1.6
    const s=Math.sin(yaw),c=Math.cos(yaw),x=axis(bindings.right,bindings.left),z=axis(bindings.down,bindings.up)
    center.x=T.MathUtils.clamp(center.x+(c*x+s*z)*dt*distance*.65,-width/2,width/2)
    center.z=T.MathUtils.clamp(center.z+(c*z-s*x)*dt*distance*.65,-width/2,width/2)
    center.y=height(center.x,center.z)
    const base=cameraPitch(center,distance,s,c,game?.entities??[],game?.players)
    const desired=generated?hillPitch(center,distance,s,c,base,height):base
    if(generated)scene.fog.density=Math.min(.009,.63/distance)
    if(heavens)scene.fog.density=Math.min(.006,.34/distance)
    lift=Math.max(desired,desired+(lift-desired)*Math.exp(-dt*7))
    const pitch=lift
    camera.position.set(s*Math.cos(pitch),Math.sin(pitch),c*Math.cos(pitch)).multiplyScalar(distance).add(center)
    camera.lookAt(center)
    if(heavens){
      const tick=!game?0:recording?world/100:game.tick+T.MathUtils.clamp((ms-tickAt)*(game.settings.speed??1)*(game.liveRate??1)/100/(game.stretch??1),0,1)
      skyReport=heavens(tick*.1/(game?.liveRate??1),world*.001,center,skyOn)
    }else sun.position.set(-34,46,22).add(center)
    sun.target.position.copy(center)
    if(game){
      measure?.('animation')
      const liveRate=game.liveRate??1
      const elapsedTicks=(ms-tickAt)*(game.settings.speed??1)*liveRate/100/(game.stretch??1)
      const fraction=T.MathUtils.clamp(elapsedTicks,0,1)
      const visualTick=recording?world/100:game.tick+fraction
      flights.animate(visualTick,camera,lite)
      const prepare=crowded&&nearby.begin(distance,lite)
      figures.length=0
      mounts.length=0
      if(width<448)for(const node of resources)if(hasDetail(node.userData.type))treeDetail(node,camera.position.distanceTo(node.position),lite)
      cells.detail(camera.position,lite)
      if(crowded){
        camera.updateMatrixWorld()
        frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      }
      for(const e of animated){
        const node=nodes.get(e.id)
        if(assets?.detail(node,camera.position.distanceTo(node.position),lite));
        else if(e.housing===2&&(e.type==='stable'||e.type==='siege'))yardDetail(node,camera.position.distanceTo(node.position),lite)
        else if(e.type==='stable')stableDetail(node,camera.position.distanceTo(node.position),lite)
        else if(e.type==='farm'&&e.housing===1)fieldDetail(node,camera.position.distanceTo(node.position),lite)
        else if(e.type==='siege')workshopDetail(node,camera.position.distanceTo(node.position),lite)
        else if(e.type==='berries')berryDetail(node,camera.position.distanceTo(node.position),lite)
        else if(isBuilding(e.type))roofDetail(node,camera.position.distanceTo(node.position),lite)
        if(external&&(e.type==='fish'||e.type==='deer'||e.type==='carcass'))sceneryDetail(node,camera.position.distanceTo(node.position),lite)
        if(e.type==='fish'){
          fishingPose(node,e,world*.001)
          continue
        }
        if(e.type==='carcass'){
          const age=recording?visualTick:game.tick+Math.min(elapsedTicks,game.settings.speed===2?2:1)
          animateDeerFall(node,age)
          continue
        }
        if(e.type==='deer'){
          const progress=recording?recording.speed===0?1:visualTick-game.tick:
            elapsedTicks/(game.settings.speed===2?2:1)
          animateDeer(node,progress,height)
          continue
        }
        if(!['soldier','villager','priest','prophet','boat'].includes(e.type))continue
        const dx=e.x-node.position.x,dz=e.z-node.position.z,moving=Math.hypot(dx,dz)>.02
        if(moving)node.rotation.y=Math.atan2(dx,dz)
        else if(e.facing!==undefined)node.rotation.y=e.facing
        const f=recording?.speed===0?1:1-Math.exp(-dt*23*(recording?.speed??1))
        if(!recording&&liveRate<1&&node.userData.fromX!==undefined){
          const progress=T.MathUtils.clamp(elapsedTicks/(game.settings.speed===2?2:1),0,1)
          node.position.x=T.MathUtils.lerp(node.userData.fromX,e.x,progress)
          node.position.z=T.MathUtils.lerp(node.userData.fromZ,e.z,progress)
        }else{
          node.position.x+=dx*f;node.position.z+=dz*f
        }
        node.position.y=displayHeight(e,node.position.x,node.position.z)
        if(e.type==='boat'){
          const distance=camera.position.distanceTo(node.position)
          if(e.hunter)hunterPose(node,e,world*.001,distance,lite,node.userData.underway)
          else fishingPose(node,e,world*.001,distance,lite,visualTick)
          units?.detail(node,distance,lite,e,world*.001,e.hunter?node.userData.underway:moving||e.order?.type==='move')
          continue
        }
        // Detached skeletons retain interpolation, orders and minimap icons.
        // Reattach before posing so panning never shows a stale animation.
        if(crowded){
          extent.center.copy(node.position)
          extent.center.y+=1.12
          if(!frustum.intersectsSphere(extent)){
            // At street level a short pan can reveal a close rig in a single
            // frame. Check the same 18 m focus area before dropping the node.
            if(prepare&&distance<18&&node.visible)nearby.consider(node,center)
            if(node.parent)scene.remove(node)
            continue
          }
        }
        if(!node.parent)scene.add(node)
        const aiming=e.order?.target??(game.tick-e.shot?.tick<2?e.shot.target:null)
        if(!moving&&aiming){
          const target=nodes.get(aiming)
          if(target){
            const offset=node.userData.seat?.shootAngle??0
            node.rotation.y=Math.atan2(target.position.x-e.x,target.position.z-e.z)-offset
          }
        }
        const range=camera.position.distanceTo(node.position)
        units?.detail(node,range,lite,e,world*.001,moving)
        if(node.userData.poseTower){
          const deploy=!moving&&node.userData.bridgeYaw!==undefined
          if(deploy)node.rotation.y=node.userData.bridgeYaw
          node.userData.poseTower(range,lite,terrain?.groundAt,node.userData.bridgeSeek?1:dt*(recording?.speed??1),deploy)
          node.userData.bridgeSeek=false
          if(node.visible)mounts.push(node.userData.mount)
          continue
        }
        const poseMachine=node.userData.poseRam??node.userData.poseLauncher??node.userData.poseGun
        if(poseMachine){
          poseMachine(range,lite,visualTick-node.userData.impactTick,terrain?.groundAt,dt*(recording?.speed??1))
          if(node.visible)mounts.push(node.userData.mount)
          continue
        }
        detail(node,crowded&&range>21?range*1.65:range,lite)
        const working=e.type==='villager'&&['gather','build','repair'].includes(e.order?.type)
        pose(node,e,working&&!recording?world*liveRate:world,moving,terrain?.groundAt)
        if(node.userData.mount&&node.visible)mounts.push(node.userData.mount)
        let skin=node.userData.skin
        // External figures arrive later and bring a new mesh.
        if(!skin?.parent)skin=node.userData.skin=(node.userData.rider??node).children.find(part=>part.isSkinnedMesh)
        if(skin){
          skin.visible=true
          setBoneAutoUpdate(node,!crowded)
          if(crowded)figures.push(skin)
          const extra=skin.userData.extra
          if(extra){
            extra.visible=true
            if(crowded)figures.push(extra)
          }
          if(prepare&&node.visible)nearby.consider(node,center)
        }
      }
      if(flag.visible){
        const cloth=pennant.geometry.attributes.position
        for(let i=0;i<cloth.count;i++){
          const u=cloth.getX(i)+.48
          cloth.setZ(i,u*.13*Math.sin(u*7-world*.005))
        }
        cloth.needsUpdate=true
        flag.rotation.y=yaw
      }
      measure?.('overlay')
      morale.frame(nodes)
      for(const spray of vortices)if(spray.visible)spray.rotation.y=world*.004
      drawPreview()
      eruptions(game,visualTick)
      traces(nodes,world,visualTick)
      damage(game,world,nodes)
      siteWrecks.update(world)
      siteBodies.update(world)
      measure?.hud?.('bars',health,ring.geometry)
      bars()
      measure?.hud?.('map')
      minimap()
      measure?.hud?.('done')
      const elapsed=(ms-flash)/620
      indicator.visible=flash>0&&elapsed<1
      if(indicator.visible)indicator.scale.setScalar(.28+elapsed*.92)
      if(indicator.visible)indicator.material.opacity=1-elapsed
    }
    // Limit expensive 3D passes independently of camera input, picking,
    // minimap updates and the server tick (especially on software WebGL).
    // A slow software pass may outlive the entire frame interval. Only
    // submit another capped pass once the previous one has left the GPU.
    if(frameFence){
      const gl=renderer.getContext()
      if(gl.clientWaitSync(frameFence,0,0)===gl.TIMEOUT_EXPIRED){
        measure?.('end')
        return
      }
      gl.deleteSync(frameFence)
      frameFence=null
    }
    if(ms<nextRender){
      measure?.('end')
      return
    }
    nextRender=ms+frameMs
    measure?.('terrain')
    const cell=Math.round(center.x/48)+1000*Math.round(center.z/48)
    if(woodsDirty&&terrain.woods){terrain.woods(resources.filter(node=>node.userData.type==='tree'));woodsDirty=false}
    if(terrain&&wearCell!==cell){terrain.wear.flat(yards,center);wearCell=cell}
    animals?.(world*.001,camera);terrain?.(world*.001,renderer,camera,center)
    measure?.('occlusion')
    sightMode.update(camera,actors,renderer)
    measure?.('scene')
    try{renderer.render(scene,camera)}finally{forest.restore();mounted.restore();cells.restore()}
    if(frameMs&&!contextLost()){
      const gl=renderer.getContext()
      frameFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      // Let input and socket handlers run after a long synchronous draw.
      nextRender=Math.max(nextRender,performance.now()+Math.min(100,frameMs/4))
    }
    if(crowded&&!document.hidden)nearby.schedule()
    if(probe&&!document.hidden&&!contextLost())canvas.dispatchEvent(new Event('earth-render'))
    if(reportRate){
      if(frameStart===undefined||document.hidden){
        frameStart=document.hidden?undefined:ms
        rendered=0
      }else{
        rendered++
        if(ms-frameStart>=1000){
          reportRate(rendered*1000/(ms-frameStart))
          frameStart=ms
          rendered=0
        }
      }
    }
    measure?.('end')
    if(recovering&&!contextLost()){
      recovering=false
      onRecovered?.()
    }
  })
  return {previewCitizens(canvas,choice,seat,epoch,portraitGroup){
    if(!contextLost())civicPortrait(renderer,canvas,choice,colors[seat],epoch,portraitGroup)
  },onFrameRate(callback){reportRate=callback},sightMode:sightMode.setMode,sky(on){if(on!==undefined)skyOn=on;return heavens&&skyReport},flare,clearFlares:()=>flares.clear(),listener:()=>({x:center.x,z:center.z,distance,yaw}),contextLost,facePlainsTown(base){yaw=plainsYaw(base)},sync,reset,playbackTime,pick,ground,rectangle,center,confirm,preview,siteTurn,wallAnchor,runwayAnchor,march:marchView(scene,height),preloadState:()=>({queued:preloadQueue.length,done:preloadDone,failed:preloadFailed})}
}
