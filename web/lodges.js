import {keep,keeps} from './keep.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {epochStyle} from './epoch-style.js'

const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.89,side:T.DoubleSide})
const finial=new T.IcosahedronGeometry(1,0)
const ball=new T.SphereGeometry(1,10,7)
const rod=new T.CylinderGeometry(.76,1,1,8)
const unitBox=new T.BoxGeometry(1,1,1)
const tinted=new WeakMap()
const styleTints=[null,
  {Timber:[.90,.87,.82],Reed:[.60,.66,.72]},
  {Timber:[1.0,.78,.69],Reed:[.62,.62,.64]},
  {Timber:[.82,.89,.91],Reed:[.60,.75,.80]},
]
const brick=0x9e5a44,brickDark=0x7e4536,iron=0x444c50,ironLight=0x69757a
const concrete=0x9aa4a5,glass=0x1f394b,solar=0x1f394b,slate=0x4b555a,wood=0x5b4432,woodDark=0x3f3025

function part(group,shape,color,x,y,z,w,h,d,angle=0){
  const geo=shape.clone()
  geo.scale(w,h,d).rotateZ(angle).translate(x,y,z)
  const c=new T.Color(color)
  const rgb=new Float32Array(geo.attributes.position.count*3)
  for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
  geo.setAttribute('color',new T.BufferAttribute(rgb,3))
  group.push(geo.index?geo.toNonIndexed():geo)
}
function box(group,color,x,y,z,w,h,d,angle=0){
  part(group,unitBox,color,x,y,z,w,h,d,angle)
}
function cyl(group,color,x,y,z,r,h,segments=12){
  part(group,new T.CylinderGeometry(1,1,1,segments),color,x,y,z,r,h,r)
}
function cone(group,color,x,y,z,r,h,segments=12){
  part(group,new T.ConeGeometry(1,1,segments),color,x,y,z,r,h,r)
}
function batch(parts){
  const mesh=new T.Mesh(mergeGeometries(parts),paint)
  mesh.name='lodge-detail'
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}
function styledHall(house,style){
  const hall=house.clone()
  const ratios=style===0?null:styleTints[style]
  hall.traverse(mesh=>{
    if(!mesh.isMesh)return
    mesh.castShadow=mesh.receiveShadow=true
    if(!ratios)return
    const ratio=ratios[mesh.name]??ratios.Timber
    let cached=tinted.get(mesh.material)
    if(!cached){cached={};tinted.set(mesh.material,cached)}
    const key=style+':'+mesh.name
    if(!cached[key]){
      const material=mesh.material.clone()
      material.color.setRGB(...ratio)
      cached[key]=material
    }
    mesh.material=cached[key]
  })
  return hall
}

// Two pendants on opposite sides, clear of the upper arrow loops.
function pennants(parts,{x,z,width,height},team){
  const brass=0xb08a4d,linen=0xe0d4ab
  for(const sign of [-1,1]){
    const face=z+sign*(width/2+.065),top=height-2.85
    box(parts,woodDark,x,top,face,.62,.042,.062)
    for(const edge of [-1,1]){
      part(parts,finial,brass,x+edge*.31,top,face,.047,.047,.047)
      box(parts,linen,x+edge*.194,top-.415,face,.023,.8,.034)
    }
    box(parts,team,x,top-.415,face,.37,.8,.027)
    box(parts,linen,x,top-.33,face,.145,.145,.036,Math.PI/4)
    for(const edge of [-1,1])box(parts,brass,x+edge*.08,top-.64,face,.206,.029,.035,edge*.62)
  }
}

function townDetails(parts,style,team){
  if(style===1){
    pennants(parts,keeps.town,team)
    for(const x of [-1.65,1.65]){
      box(parts,team,x,1.15,3.68,.34,.72,.025)
    }
  }else if(style===2){
    for(const [x,z,h] of [[-2.2,-1.8,6.3],[1.8,-2.2,5.5]]){
      box(parts,brick,x,h/2,z,.58,h,.58)
      for(const y of [h*.55,h*.78,h*.94])box(parts,iron,x,y,z,.64,.08,.64)
      box(parts,iron,x,h+.09,z,.7,.16,.7)
      box(parts,ironLight,x,h+.2,z,.44,.08,.44)
    }
    box(parts,brick,3.05,1.25,-1.15,1.25,2.5,2.55)
    box(parts,iron,3.05,2.55,-1.15,1.4,.12,2.7)
    box(parts,team,3.69,1.85,-1.15,.035,.55,1.9)
    box(parts,0x2b3032,3.69,1.05,-1.15,.035,1.05,1.1)
  }else if(style===3){
    box(parts,concrete,0,2.65,3.55,3.4,.18,1.25)
    for(const x of [-1.45,1.45])box(parts,ironLight,x,1.35,4.02,.12,2.55,.12)
    box(parts,glass,0,1.55,3.55,2.9,1.9,.09)
    for(const x of [-.95,0,.95])box(parts,ironLight,x,1.55,3.61,.06,1.9,.03)
    box(parts,team,0,2.79,4.2,2.6,.08,.05)
    for(const x of [-.85,.85])box(parts,solar,x,2.77,3.55,1.1,.05,.86)
    part(parts,rod,ironLight,-2.1,5.6,-1.8,.055,3.2,.055)
    for(const y of [6.4,6.85])box(parts,ironLight,-2.1,y,-1.8,.9,.045,.045)
    part(parts,ball,ironLight,-2.1,7.22,-1.8,.09,.09,.09)
    box(parts,solar,.9,5.32,-1.3,1.35,.06,.8)
    for(const dx of [-.45,0,.45])box(parts,ironLight,.9+dx,5.36,-1.3,.035,.035,.84)
  }
}

function barracksDetails(parts,style,team){
  if(style===1){
    pennants(parts,keeps.barracks,team)
    box(parts,team,0,1.02,3.11,1.4,.18,.03)
  }else if(style===2){
    for(const [x,z,h,w] of [[-1.85,-1.7,5.7,.48],[1.85,-1.85,4.6,.34]]){
      box(parts,brick,x,h/2,z,w,h,w)
      for(const y of [h*.56,h*.79,h*.95])box(parts,iron,x,y,z,w+.06,.075,w+.06)
      box(parts,iron,x,h+.08,z,w+.12,.14,w+.12)
    }
    box(parts,brick,2.5,1.08,-.25,1.35,2.16,2.35)
    box(parts,iron,2.5,2.22,-.25,1.5,.12,2.5)
    box(parts,team,3.19,1.62,-.25,.035,.52,1.85)
    box(parts,0x2b3032,3.19,.92,-.25,.035,1.15,1.1)
  }else if(style===3){
    box(parts,concrete,2.55,1.15,-.35,1.5,2.3,2.7)
    box(parts,ironLight,2.55,2.34,-.35,1.66,.12,2.86)
    box(parts,glass,3.31,1.35,-.35,.06,1.35,2.15)
    for(const z of [-1.05,.35])box(parts,ironLight,3.35,1.35,z,.035,1.35,.05)
    box(parts,team,2.55,2.45,-.35,1.4,.06,.05)
    box(parts,solar,2.55,2.46,-.35,1.12,.055,1.95)
    part(parts,rod,ironLight,-1.65,3.7,-1.55,.055,3.35,.055)
    for(const y of [4.45,4.92])box(parts,ironLight,-1.65,y,-1.55,.9,.045,.045)
    part(parts,ball,ironLight,-1.65,5.43,-1.55,.09,.09,.09)
  }
}

function archeryDetails(parts,style,team){
  if(style===1){
    const x=-1.35,z=-.9
    for(const sx of [-1,1])for(const sz of [-1,1])
      box(parts,woodDark,x+sx*.3,1.55,z+sz*.3,.16,3.1,.16)
    box(parts,wood,x,1.35,z,.66,1.7,.66)
    box(parts,woodDark,x,2.26,z,.82,.14,.82)
    for(const [dx,dz] of [[-.34,-.34],[.34,-.34],[-.34,.34],[.34,.34]])
      box(parts,woodDark,x+dx,2.62,z+dz,.12,.62,.12)
    cone(parts,slate,x,3.33,z,.62,.8,8)
    box(parts,0x221b16,x,2.05,z+.345,.15,.42,.04)
    box(parts,team,x,1.72,z+.365,.3,.72,.03)
    for(const sx of [-1,1]){
      for(let i=0;i<5;i++)box(parts,woodDark,sx*1.5,.26+i*.02,-1.25+i*.62,.08,.52,.08)
      for(const y of [.2,.38])box(parts,wood,sx*1.5,y,0,.05,.055,2.6)
    }
  }else if(style===2){
    const x=-1.35,z=-.85
    box(parts,brick,x,2.0,z,.46,4.0,.46)
    for(const y of [2.0,2.7,3.45])box(parts,iron,x,y,z,.52,.07,.52)
    box(parts,iron,x,4.08,z,.58,.14,.58)
    box(parts,ironLight,x,4.18,z,.34,.07,.34)
    box(parts,slate,0,2.28,1.06,3.55,.12,1.42)
    for(const sx of [-1,1])for(const zz of [.46,1.66])
      box(parts,iron,sx*1.78,1.14,zz,.095,2.28,.095)
    box(parts,ironLight,0,2.36,1.76,3.55,.08,.05)
    box(parts,team,0,2.27,1.78,2.7,.12,.035)
  }else if(style===3){
    box(parts,concrete,0,2.32,1.06,3.55,.13,1.42)
    for(const sx of [-1,1])for(const zz of [.46,1.66])
      box(parts,ironLight,sx*1.78,1.16,zz,.085,2.32,.085)
    for(const x of [-1.02,0,1.02])box(parts,solar,x,2.42,1.06,1.02,.055,1.12)
    for(const x of [-1.02,0,1.02])for(const dx of [-.34,0,.34])
      box(parts,ironLight,x+dx,2.46,1.06,.03,.03,1.14)
    box(parts,team,0,2.26,1.78,2.9,.1,.035)
    const x=1.25,z=-.95
    part(parts,rod,ironLight,x,1.95,z,.05,3.7,.05)
    for(const y of [2.9,3.35])box(parts,ironLight,x,y,z,.72,.04,.04)
    box(parts,glass,x,3.55,z,.24,.22,.28)
    part(parts,ball,ironLight,x,3.82,z,.075,.075,.075)
  }
}

export function styledLodge(house,epoch=3){
  return styledHall(house,epochStyle(epoch))
}

// The shared hall has a 2.29 m lintel and 1.31 m clear width before
// fitting. Keep the footprint and roof pitch, even for the smaller sheds.
const fittedTimber=new WeakMap()
function fitEntrance(hall,sx,sy,style){
  const timber=hall.getObjectByName('Timber'),roof=hall.getObjectByName('Reed')
  if(!timber||!roof)return
  // Timber, masonry, industrial and modern halls use progressively
  // taller wall plates. Only the walls grow, not the roof or foundation.
  const clearance=[2.15,2.25,2.45,2.55][style]
  const lift=clearance/sy-2.29
  roof.position.y+=lift
  const source=timber.geometry
  if(!fittedTimber.has(source))fittedTimber.set(source,new Map())
  const cache=fittedTimber.get(source),key=sx+':'+sy+':'+style
  if(!cache.has(key)){
    const fitted=source.clone(),p=fitted.attributes.position
    for(let i=0;i<p.count;i++){
      const y=p.getY(i),x=p.getX(i)
      p.setY(i,y+lift*T.MathUtils.clamp((y-.35)/1.65,0,1))
      // Taper the widening to zero at the corners and upper gable.
      if(Math.abs(x)<2.55){
        const width=Math.max(0,.46/sx-.655)
        p.setX(i,x+Math.sign(x)*width*Math.min(1,Math.abs(x)/.65,(2.55-Math.abs(x))/1.55)*(1-T.MathUtils.smoothstep(y,2.66,4)))
      }
    }
    fitted.computeVertexNormals()
    fitted.computeBoundingBox()
    fitted.computeBoundingSphere()
    cache.set(key,fitted)
  }
  timber.geometry=cache.get(key)
}

export function lodgeModel(type,house,team,epoch=3){
  if(!['town','barracks','archery'].includes(type))throw Error('Unsupported lodge model')
  const style=epochStyle(epoch),root=new T.Group(),parts=[]
  if(type==='archery'){
    const shed=styledHall(house,style)
    shed.scale.set(.51,.52,.33)
    fitEntrance(shed,.51*.96,.52*.96,style)
    shed.position.z=-1.05
    root.add(shed)
    const face=new T.CylinderGeometry(1,1,1,32).rotateX(Math.PI/2)
    // Leave a central approach to the shed after the .96 plot fit.
    for(const x of [-1.1,1.1]){
      for(const side of [-1,1])part(parts,rod,0x684828,x+.2*side,.69,.94,.055,1.46,.055,.22*side)
      for(const [i,tint] of [0xa67a3e,0xdec99d,team,0xeee1bc,0x8c321f].entries()){
        const r=.495-i*.096
        part(parts,face,tint,x,1.32,i?1.12+i*.01:1,r,r,i?.012:.24)
      }
    }
    for(const side of [-1,1]){
      for(let i=0;i<8;i++)part(parts,rod,0x936839,side*(.66+i*.16),.22,1.65,.066,.46+.08*Math.cos(i),.062)
      box(parts,woodDark,side*1.22,.27,1.59,1.22,.08,.07)
    }
    archeryDetails(parts,style,team)
  }else{
    const hall=styledHall(house,style)
    hall.scale.setScalar(type==='town'?.86:.64)
    const fit=type==='town'?.86:.64*.62
    fitEntrance(hall,fit,fit,style)
    if(type==='barracks')hall.rotation.y=Math.PI/2
    root.add(hall)
    part(parts,rod,0x664627,2.4,2.45,2.4,.065,4.9,.065)
    part(parts,new T.BoxGeometry(),team,3.04,4.25,2.4,1.3,1,.04)
    if(type==='town')townDetails(parts,style,team)
    else barracksDetails(parts,style,team)
  }
  const detail=batch(parts)
  if(style===1&&type!=='archery')detail.add(keep(type))
  root.add(detail)
  return root
}

// Fit the authored meshes before attaching the world-sized foundation, scaffold
// and selection ring. Keep the same transform when the epoch changes.
export function fitTrainingGround(root,type){
  if(type!=='barracks'&&type!=='archery')return
  const barracks=type==='barracks'
  const scale=barracks?.62:.96
  for(const part of root.children){
    part.scale.multiplyScalar(scale)
    part.position.multiplyScalar(scale)
    part.position.x+=barracks?-.32:0
    part.position.z+=barracks?-.17:.25
  }
}
