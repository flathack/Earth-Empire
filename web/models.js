import {launchpad} from './launchpad.js'
import {yardModel} from './continental-yard.js'
import {continentalUniversity} from './continental-university.js'
import {continentalTown} from './continental-town.js'
import {townCentre} from './town-centre.js'
import {continentalGranary} from './continental-granary.js'
import {continentalHospital} from './continental-hospital.js'
import {continentalTemple} from './continental-temple.js'
import {stableModel} from './stable-model.js'
import {treeWood} from './tree-model.js'
import {berryModel} from './berry-model.js'
import {fortModel} from './fort-model.js'
export {fortModel}
import {isFort} from './forts.js'
import {isWonder} from './wonders.js'
import {wonderModel} from './wonder-models.js'
import {templeModel} from './temple.js'
import {hospitalModel} from './hospital.js'
import {universityModel} from './university.js'
import {archeryModel} from './continental-archery.js'
import {barracksModel} from './barracks.js'
import {houseModel} from './house.js'
import {civicModel} from './civic-models.js'
import {outcrop} from './outcrops.js'
import {continentalFarm} from './continental-farm.js'
import {farmModel} from './farm.js'
import {finishLodge} from './lodge.js'
import {launcherModel} from './launcher-model.js'
import {gunModel} from './gun-model.js'
import {siegeTowerModel} from './siege-tower-model.js'
import {ramModel} from './ram-model.js'
import {siegeWorkshopModel} from './siege-workshop.js'
import {lodgeModel,fitTrainingGround} from './lodges.js'
import {epochStyle} from './epoch-style.js'
import {person} from './people.js'
import {mountedFigure,isMounted} from './mounts.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const colors = [0x4398cc,0xc54d32,0xd4ac46,0x71b17b,0x9b76db,0xd97a33,0x42c8bb,0xe68ab4]
import {treeCrown} from './crown.js'
const cache = new Map()
const paint = new T.MeshStandardMaterial({vertexColors:true,roughness:.89,side:T.DoubleSide})
const ball = new T.SphereGeometry(1,10,7)
const rod = new T.CylinderGeometry(.76,1,1,8)
const stone = new T.DodecahedronGeometry(1,1)
function part(group,shape,color,x,y,z,w,h,d,angle=0) {
  const geo=shape.clone()
  geo.scale(w,h,d).rotateZ(angle).translate(x,y,z)
  const c=new T.Color(color)
  const rgb=new Float32Array(geo.attributes.position.count*3)
  for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
  geo.setAttribute('color',new T.BufferAttribute(rgb,3))
  group.push(geo.index?geo.toNonIndexed():geo)
}
function batch(parts){
  const mesh=new T.Mesh(mergeGeometries(parts),paint)
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}
export async function models(benchmark=false){
  const house=(await new GLTFLoader().loadAsync('/lodge.glb')).scene
  house.traverse(m=>{if(m.isMesh){m.material=paint;m.castShadow=m.receiveShadow=true}})
  if(!benchmark)finishLodge(house)
  return (e,gear,epoch=3,heritage=0,climate=0)=>{
    if(e.type==='launchpad')return launchpad(colors[e.owner])
    if(!benchmark&&['gold','iron','stone'].includes(e.type))return outcrop(e.type,e.id)
    if(isFort(e.type))return fortModel(e.type,colors[e.owner],epoch)
    if(isWonder(e.type))return wonderModel(e.type,colors[e.owner],epoch,e.arena)
    if(e.type==='temple')return (e.housing===2?continentalTemple:templeModel)(colors[e.owner],epoch)
    if(e.type==='priest'||e.type==='prophet')return person(false,colors[e.owner],e.id,'spear',e.type,epoch,heritage)
    if(e.type==='hospital')return (e.housing===2?continentalHospital:hospitalModel)(colors[e.owner],epoch)
    if(e.housing===2&&(e.type==='stable'||e.type==='siege'))return yardModel(e.type,colors[e.owner],epoch)
    if(e.type==='stable')return stableModel(colors[e.owner],epoch)
    if(e.type==='siege')return siegeWorkshopModel(colors[e.owner],epoch)
    if(e.type==='soldier'&&gear==='field-gun')return gunModel(e.unit,colors[e.owner])
    if(e.type==='soldier'&&gear==='stone-launcher')return launcherModel(e.unit,colors[e.owner])
    if(e.type==='soldier'&&gear==='siege-tower')return siegeTowerModel(e.unit,colors[e.owner])
    if(e.type==='soldier'&&gear==='ram')return ramModel(e.unit,colors[e.owner])
    if(e.type==='university')return (e.housing===2?continentalUniversity:universityModel)(colors[e.owner],epoch)
    if(e.type==='archery'&&e.housing===2)return archeryModel(colors[e.owner],epoch)
    if(e.type==='barracks'&&e.housing===2)return barracksModel(colors[e.owner],epoch)
    if(e.type==='house')return houseModel(colors[e.owner],e.id,epoch,e.housing)
    if(e.type==='town'||e.type==='capital')return townCentre(e.housing===2,colors[e.owner],epoch,e.type==='capital')
    if(e.housing===2&&e.type==='settlement')return continentalTown(e.type,colors[e.owner],epoch)
    if(e.type==='settlement')return civicModel(e.type,house,colors[e.owner],epoch)
    if(e.type==='granary'&&e.housing===2)return continentalGranary(colors[e.owner],epoch)
    if(e.type==='farm'&&e.housing===1)return continentalFarm(epoch)
    if(e.type==='farm'||e.type==='granary')return farmModel(e.type,epoch)
    if(e.type==='barracks'||e.type==='archery'){
      const key='lodge:'+e.type+':'+e.owner+':'+epochStyle(epoch)
      if(cache.has(key))return cache.get(key).clone()
      const node=lodgeModel(e.type,house,colors[e.owner],epoch)
      fitTrainingGround(node,e.type)
      cache.set(key,node)
      return node.clone()
    }
    if(!benchmark && (e.type==='villager'||e.type==='soldier')){
      if(e.type==='soldier'&&isMounted(e.unit))
        return mountedFigure(e.unit,colors[e.owner],e.id,epoch,heritage)
      return person(e.type==='soldier',colors[e.owner],e.id,gear,e.unit,epoch,heritage)
    }
    const key=e.type+':'+e.owner+':'+(e.type==='tree'?climate+':'+e.id%7:e.owner<0?e.id%4:0)
    if(cache.has(key))return cache.get(key).clone()
    const root=new T.Group(), p=[],team=colors[e.owner],skin=0xb47d59
    const soldier=e.type==='soldier'
    if(soldier||e.type==='villager'){
      for(const s of [-1,1]){
        const limb=[]
        part(limb,rod,0x573f2d,0,-.32,0,.088,.64,.09)
        part(limb,ball,0x392b24,0,-.64,.05,.097,.083,.16)
        const leg=batch(limb); leg.position.set(s*.115,.73,0);root.add(leg)
        part(p,rod,skin,s*.29,1.08,.04,.074,.53,.08,.15*s)
        part(p,ball,team,s*.24,1.31,0,.12,.14,.14)
      }
      part(p,rod,team,0,.99,0,.27,.68,.175)
      part(p,rod,0x563520,0,.96,0,.26,.085,.18)
      part(p,ball,skin,0,1.51,0,.15,.198,.155)
      part(p,ball,soldier?0x926038:0x36241b,0,1.60,-.03,.168,.146,.168)
      if(soldier){
        part(p,rod,0x6a462a,.325,1.29,.19,.026,2.52,.026)
        part(p,rod,0xb88f56,.325,2.59,.19,.056,.21,.057)
        part(p,ball,0x644327,-.3,1,.21,.34,.39,.066)
        part(p,ball,team,-.3,1,.24,.31,.36,.065)
        part(p,ball,0xbd9861,-.3,1,.3,.095,.095,.052)
      }
    }else if(e.type==='berries'){
      root.add(berryModel(e.id))
    }else if(e.type==='tree'){
      const {canopy,tips}=treeCrown(e.id,climate)
      root.add(canopy,treeWood(e.id,tips,climate))
    }else{
      for(let i=0;i<11;i++){
        const r=.55+(i%4)*.16
        part(p,stone,i%3?0x807d72:({gold:0xd9a442,iron:0x864526,stone:0xbab4a5}[e.type]??0x72695f),Math.sin(i*2.4),.15+i%3*.22,Math.cos(i*2.4),r*.87,r*.68,r*.97,i)
      }
    }
    if(p.length)root.add(batch(p))
    cache.set(key,root)
    return root.clone()
  }
}
