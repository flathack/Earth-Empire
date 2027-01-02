import {crownDetail,importedTree,treeLimits} from './crown.js'
import {barkMaterial,pickLevel,sceneryDetail} from './scenery.js'
import * as T from 'three'
import {kernel} from './kernel.js'
import {isPalm,palmStem} from './palm.js'
import {surfaceLayers} from './surface.js'

const variants=new WeakMap()
let bark
const point=(x,y,z)=>new T.Vector3(x,y,z)

// Sweep irregular rings along each limb. Project the previous frame onto
// the next cross section to avoid twisting the grain as the branch bends.
function timber(id,tips,near,climate){
  const pos=[],norm=[],uv=[],colors=[],indices=[]
  const phase=id%7*1.76
  function limb(path,radii,sides,stem=false){
    let axis=point(1,0,0),v=phase
    for(let i=0;i<path.length;i++){
      const origin=path[i],start=pos.length/3
      const dir=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize()
      if(Math.abs(axis.dot(dir))>.99)axis.set(0,0,1)
      axis.addScaledVector(dir,-axis.dot(dir)).normalize()
      const other=dir.clone().cross(axis)
      if(i)v+=origin.distanceTo(path[i-1])/1.2
      const tone=.65+.35*T.MathUtils.clamp(origin.y*1.6,0,1)
      for(let j=0;j<=sides;j++){
        const a=Math.PI*2*j/sides
        const rib=Math.sin(5*a+phase+origin.y*.6)
        const r=radii[i]*(1+rib*(stem&&origin.y<.5 ? .16 : .06)+.045*Math.cos(3*a-phase))
        const n=axis.clone().multiplyScalar(Math.cos(a)).addScaledVector(other,Math.sin(a))
        pos.push(origin.x+n.x*r,origin.y+n.y*r,origin.z+n.z*r)
        norm.push(n.x,n.y,n.z)
        uv.push(j/sides,v)
        colors.push(tone,tone,tone*.96)
        if(i&&j){
          const k=start+j,b=k-sides-1
          indices.push(b-1,b,k,k,k-1,b-1)
        }
      }
    }
  }
  if(!tips){
    // A slender ringed stem leans and ends below the fronds.
    const steps=near?[-.03,.02,.06,.12,.2,.3,.4,.5,.6,.7,.8,.9,1]:[-.03,.1,.35,.7,1]
    limb(steps.map(t=>palmStem(id,t)),steps.map((t,i)=>(t<.03?.25:.155-.05*t)*(near&&i%2?1.09:1)),near?12:6)
    return shape()
  }
  const bend=y=>point(.12*(Math.sin(y*1.4+phase)-Math.sin(phase)),y,.055*y*Math.cos(phase))
  const levels=near?[-.21,.04,.32,.72,1.3,1.85,2.4,3.2,4.35]:[-.21,.52,1.85,3.2,4.35]
  limb(levels.map(bend),near?[.46,.375,.29,.238,.218,.2,.153,.104,.021]:[.4,.25,.2,.104,.021],near?20:8,true)
  if(near)for(let i=0;i<7;i++){
    const a=phase+i*2.4
    const foot=(r,h,turn=0)=>point(r*Math.cos(a+turn),h,r*Math.sin(a+turn))
    limb([foot(.14,.37),foot(.34,.1),foot(.52,.01,.14),foot(.79+.16*Math.cos(a),-.13,.26)],[.122,.13,.079,.023],7)
  }
  for(const [i,tip] of tips.entries()){
    if(!near&&i%2)continue
    // Evergreen boughs follow the leader, dry crowns fork low.
    const base=bend(climate===1?Math.min(4.2,tip.y-.11):1.38+(i*7%13)*.082)
    const elbow=base.clone().lerp(tip,.57)
    elbow.y+=climate===2 ? .36 : climate===1 ? -.09 : .21*Math.sin(i+phase)
    elbow.z+=.13*Math.cos(i)
    limb([base,elbow,tip],[.088,.053,.012],near?7:4)
    if(near){
      const twig=tip.clone().add(climate===1
        ? point(.2*Math.sin(i),-.18,.2*Math.cos(i))
        : point(.36*Math.sin(i),.25,.36*Math.cos(i)))
      limb([elbow,twig],[.035,.007],4)
    }
  }
  return shape()
  function shape(){
    const geo=new T.BufferGeometry()
    for(const [key,data] of Object.entries({position:pos,normal:norm,uv,color:colors}))
      geo.setAttribute(key,new T.Float32BufferAttribute(data,key==='uv'?2:3))
    return geo.setIndex(indices)
  }
}

export function treeWood(id,tips,climate=0){
  const imported=importedTree(id,climate)?.holz
  if(imported){
    for(const geometry of imported)variants.set(geometry,{imported})
    const mesh=new T.Mesh(imported[2],barkMaterial())
    mesh.name='trunk'
    mesh.castShadow=mesh.receiveShadow=true
    return mesh
  }
  if(isPalm(id,climate)){
    tips=null
  }
  if(!bark){
    bark=new T.MeshStandardMaterial(surfaceLayers(kernel.bark_surface()))
    bark.map.colorSpace=T.SRGBColorSpace
    bark.normalScale.setScalar(.42)
    bark.aoMapIntensity=.55
  }
  const pair=[timber(id,tips,false,climate),timber(id,tips,true,climate)]
  for(const geo of pair)variants.set(geo,pair)
  const mesh=new T.Mesh(pair[0],bark)
  mesh.name='trunk'
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

// Resources whose surfaces depend on the distance.
export const hasDetail=type=>type==='tree'||type==='gold'||type==='iron'||type==='stone'
export function treeDetail(node,distance,lite){
  const rock=node.getObjectByName('outcrop')
  if(rock)return sceneryDetail(rock,distance,lite)
  crownDetail(node,distance,lite)
  const mesh=node.getObjectByName('trunk')
  if(!mesh)return
  const pair=variants.get(mesh.geometry),forms=pair.imported
  if(forms){
    mesh.geometry=forms[pickLevel(distance,forms.indexOf(mesh.geometry),treeLimits(lite))]
    return
  }
  const limit=lite?11:21
  mesh.geometry=pair[Number(distance<limit+(mesh.geometry===pair[1]?2:0))]
}
