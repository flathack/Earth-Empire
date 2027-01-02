import * as T from 'three'
import {kernel} from './kernel.js'
import {leafMap,pickLevel,plant} from './scenery.js'
import {seasonUniforms} from './sky-state.js'
import {frondMaterial,isPalm,palmCrown} from './palm.js'

const levels=new WeakMap()
const materials=new Map()
// One painted atlas covers every species. Its mipmaps keep their coverage.
function paintedLeaves(){
  if(!materials.has('painted'))materials.set('painted',leafPaint(leafMap(),true))
  return materials.get('painted')
}
function leafMaterial(climate){
  if(materials.has(climate))return materials.get(climate)
  const ptr=kernel.climate_leaf_surface(climate)
  const map=new T.DataTexture(new Uint8Array(kernel.memory.buffer,ptr,256*256*4).slice(),256,256)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const leaves=leafPaint(map,climate===0)
  materials.set(climate,leaves)
  return leaves
}
function leafPaint(map,seasonal=false){
  const leaves=new T.MeshLambertMaterial({map,alphaTest:.32,side:T.DoubleSide,vertexColors:true})
  // Normals describe the volume of a spray. Light both sides of each
  // thin leaf from that same volume, also when the camera is underneath.
  if(seasonal)leaves.customProgramCacheKey=()=>'seasonal-leaves'
  leaves.onBeforeCompile=shader=>{
    if(seasonal)shader.uniforms.leafSeason=seasonUniforms.leafSeason
    // Keep distant woods legible against sunlit terrain. Fade gradually
    // across the mesh transition instead of changing colour at the LOD.
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvColor.rgb *= mix(1.0,0.38,smoothstep(42.0,125.0,-mvPosition.z));')
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;')
    if(seasonal)shader.fragmentShader='uniform vec4 leafSeason;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      diffuseColor.rgb*=leafSeason.rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.78,.84)*(.45+.6*dot(diffuseColor.rgb,vec3(1.3))),leafSeason.a);`)
  }
  return leaves
}

// Curve each leaf spray around its shoot. Adjacent sprays overlap at
// different elevations without a common axis or a flat intersection.
export function foliage(shoots=[{tip:new T.Vector3(),size:1,angle:0,color:new T.Color(0xffffff)}],far=false,climate=0,woodland=false){
  const xyz=[],uv=[],normals=[],colors=[],indices=[]
  for(const {tip,size,angle,color} of shoots){
    for(const i of woodland?[1,4]:far?[4]:[0,1,2,4]){
      const a=angle+i*2.4
      const lift=.12+i*.21+(woodland ? .32*Math.sin(5*a):0)
      const outward=new T.Vector3(Math.cos(a),lift,Math.sin(a)).normalize()
      if(i===4)outward.set(.29*Math.cos(a),1,.29*Math.sin(a)).normalize()
      const across=new T.Vector3(-Math.sin(a),0,Math.cos(a))
      const up=outward.clone().cross(across).normalize()
      const origin=xyz.length/3
      function add(x,y,z){
        const p=outward.clone().multiplyScalar(z).addScaledVector(across,x).addScaledVector(up,y)
        const n=p.clone().addScaledVector(outward,.35)
        n.y+=.46
        n.normalize().toArray(normals,normals.length)
        if(climate===1){
          // Gravity pulls down each branch fan. Snow catches on the top.
          p.y=p.y*.52-.38*Math.hypot(p.x,p.z)
        }else if(climate===2)p.y*=.43
        p.multiplyScalar(woodland?size*(.97+.19*Math.sin(3*a)):far?size*1.35:size).add(tip).toArray(xyz,xyz.length)
        const light=.76+.21*n.y+.09*Math.sin(a*7)
        if(climate===1){
          const snow=T.MathUtils.smoothstep(n.y+.21*Math.cos(a*4),.52,.98)*.69
          colors.push(color.r*light+snow*.83,color.g*light+snow*.94,color.b*light+snow)
        }else colors.push(color.r*light,color.g*light,color.b*light)
      }
      add(0,0,far ? .52 : .7)
      uv.push(.5,.5)
      for(let j=0;j<8;j++){
        const theta=Math.PI*j/4
        const x=Math.cos(theta),y=Math.sin(theta)
        const reach=woodland?1+.24*Math.cos(7*a+j*2.7):1
        add(x*1.26*reach,y*1.11*reach,(far?-.32:.07)+.18*Math.sin(a+j*3))
        uv.push(.5+x*.57,.5+y*.57)
        indices.push(origin,origin+1+j,origin+1+(j+1)%8)
      }
    }
  }
  const geo=new T.BufferGeometry()
  for(const [name,data] of Object.entries({position:xyz,normal:normals,uv,color:colors}))
    geo.setAttribute(name,new T.Float32BufferAttribute(data,name==='uv'?2:3))
  geo.userData.climate=climate
  return [geo.setIndex(indices),leafMaterial(climate)]
}

// The jungle mixes procedural palms with the broad-leaved models.
export const importedTree=(id,climate)=>isPalm(id,climate)?undefined:plant(`tree-${climate===3?0:climate}-${Math.abs(id)%7}`)
// Shrubs share the leaf atlas. All three levels use the same material.
export function importedFoliage(geometries,name){
  for(const geometry of geometries)levels.set(geometry,{imported:geometries})
  const mesh=new T.Mesh(geometries.at(-1),paintedLeaves())
  mesh.name=name
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

export function treeCrown(id,climate=0){
  const imported=importedTree(id,climate)
  if(imported)return {canopy:importedFoliage(imported.krone,'crown'),tips:[]}
  const variant=id%7
  if(isPalm(id,climate)){
    const [near,far]=palmCrown(id),pair={near,far,woodland:far}
    levels.set(near,pair)
    levels.set(far,pair)
    const canopy=new T.Mesh(far,frondMaterial())
    canopy.name='crown'
    canopy.castShadow=canopy.receiveShadow=true
    return {canopy,tips:[]}
  }
  let seed=(variant+1)*731
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const tips=[],shoots=[]
  const width=.88+rand()*.28,height=4.8+rand()*.73
  const base=new T.Color([0x728442,0x697f39,0x879746,0x607a41,0x75823c,0x758c40,0x798748][variant])
  if(climate===1)base.setHex([0x274947,0x345550,0x34534a][variant%3])
  if(climate===2)base.setHex([0x888039,0x777239,0x938449,0x707038][variant%4])
  if(climate===3)base.setHex([0x3f7428,0x356a2a,0x4c7f2b,0x2f6030][variant%4])
  for(let i=0;i<24;i++){
    const a=variant+i*2.4+rand()*.53
    let radius=width*(.28+rand()*.42+1.24*Math.sqrt(1-i/24))
    let y=height-1.73*(1-i/24)+rand()*.62-.42
    const t=i/23
    if(climate===1){
      radius=width*(1-t)*(.93+.54*rand())
      y=1.98+Math.floor(i/4)*.55+rand()*.25+t*(height-4.7)+.62*t**10
    }else if(climate===2){
      radius=width*1.94*Math.sqrt(1-t)
      y=height-.64+.22*t+rand()*.35-.2*Math.cos(a*3)
    }else if(climate===3){
      // Emergent trees spread a high, flat crown above the undergrowth.
      radius*=1.42
      y=y*1.18+.5
    }
    const tip=new T.Vector3(Math.sin(a)*radius,y,Math.cos(a)*radius)
    tips.push(tip)
    const color=base.clone().multiplyScalar(.54+.45*rand()+.39*i/24)
    let size=.69+rand()*.52
    if(climate===1)size*=1.08-.66*t
    if(climate===2)size*=.65
    if(climate===3)size*=1.22
    shoots.push({tip,size,angle:a,color})
  }
  const [near,paint]=foliage(shoots,false,climate)
  const [far]=foliage(shoots,true,climate)
  const pair={near,far,shoots}
  levels.set(near,pair)
  levels.set(far,pair)
  const canopy=new T.Mesh(far,paint)
  canopy.name='crown'
  canopy.castShadow=canopy.receiveShadow=true
  return {canopy,tips}
}

// The crown and the wood of an imported tree switch together.
export const treeLimits=lite=>lite?[9,34]:[19,58]
export function crownDetail(node,distance,lite,name='crown'){
  const mesh=node.getObjectByName(name)
  if(!mesh)return
  const pair=levels.get(mesh.geometry),forms=pair?.imported
  if(forms){
    mesh.geometry=forms[pickLevel(distance,forms.indexOf(mesh.geometry),treeLimits(lite))]
    return
  }
  const limit=lite?28:58
  mesh.geometry=distance<limit+(mesh.geometry===pair.near?5:0)?pair.near:pair.far
}

// Shared by the decorative instances only. A side spray breaks up the
// shallow top fan at grazing angles without switching LOD mid-flight.
export function woodlandCrown(geometry){
  const pair=levels.get(geometry)
  if(pair.imported)return pair.imported[2]
  return pair.woodland??=foliage(pair.shoots,false,geometry.userData.climate,true)[0]
}
