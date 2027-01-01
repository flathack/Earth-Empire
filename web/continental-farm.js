import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {epochStyle} from './epoch-style.js'
import {kernel} from './kernel.js'
import {finish} from './house.js'

const {sin,cos,PI}=Math
const templates=new Map(),tiers=new WeakMap()
const oak=0x875930,bark=0x53331f,steel=0x859396,iron=0x435252,flax=0xdfae59
const equipment=new T.MeshStandardMaterial({roughness:.72,vertexColors:true})

// The cross paths run all the way to the field edge. Keep people at their
// normal world scale and plant individual rows on either side of the paths.
function plot(style,far=false){
  const group=new T.Group()
  let seed=8465
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function add(name,geometry,material){
    const mesh=new T.Mesh(geometry,material)
    mesh.name='field-'+name
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
  }
  const segments=far?24:52
  const soil=new T.PlaneGeometry(2,2,segments,segments).rotateX(-PI/2)
  const p=soil.attributes.position,earth=[]
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getZ(i)
    const x=3.985*u*Math.sqrt(1-v*v*.5),z=3.985*v*Math.sqrt(1-u*u*.5)
    const path=Math.min(Math.abs(x),Math.abs(z))<.64
    const ridge=path?0:.5+.5*cos(x*PI/.17)
    const y=.013+.012*rand()+.052*ridge
    p.setXYZ(i,x,y,z)
    soil.attributes.uv.setXY(i,x,z)
    earth.push(...new T.Color(path?0xc09465:0x865132).multiplyScalar(.62+ridge*.52+rand()*.28).toArray())
  }
  soil.setAttribute('color',new T.Float32BufferAttribute(earth,3))
  soil.computeVertexNormals()
  add('soil',soil,finish('clay'))

  // Narrow blades are real geometry so that the same mesh can be rendered
  // with the translucent placement material and in the shadow pass.
  const xyz=[],rgb=[],uv=[],indices=[]
  function ribbon(x,z,a,levels){
    const dx=cos(a),dz=sin(a)
    for(let i=0;i<levels.length;i++){
      const [y,lean,width,c]=levels[i],n=xyz.length/3
      // Taper to a single tip so no zero-area faces enter the normal map.
      for(let edge=-1;edge<=1;edge+=2){
        xyz.push(x+lean*dz+edge*width*dx,y,z-lean*dx+edge*width*dz)
        rgb.push(c.r,c.g,c.b)
        uv.push(x+edge*width,y)
        if(width===0)break
      }
      if(i){
        indices.push(n-2,n-1,n)
        if(width>0)indices.push(n+1,n,n-1)
      }
    }
  }
  // Keep the near seed independent of the reduced soil tessellation.
  seed=3866253403 // original sequence after 53 × 53 soil vertices
  const shade=new T.Color(0x665431)
  const leaves=[0xd7b85c,0xb7af50,0xceb145,0xa0ae4f]
  const ears=[0xffcd6d,0xf5c158,0xffdb79,0xecc966]
  for(const sx of [-1,1])for(const sz of [-1,1]){
    for(let row=0;row<17;row++)for(let j=0;j<39;j++){
      const x=sx*(.79+.17*row+.055*(rand()-.5)),z=sz*(.78+.079*j+.064*(rand()-.5))
      if(Math.hypot(x,z)>3.69)continue
      // An unplanted pad for the implements and water equipment.
      if(x>1.3&&x<2.86&&z< -1.12&&z> -2.69)continue
      const a=rand()*2*PI,h=[.99,.92,.85,.77][style]+.14*(rand()-.5)+.07*sin(3*x+z)
      const stalk=new T.Color(leaves[style]).multiplyScalar(.65+.45*rand())
      const grain=new T.Color(ears[style]).multiplyScalar(.8+.34*rand())
      if(far){
        // A pair of crossed sheaves replaces three stalks and their leaves.
        if((row+j)%3===0)for(const angle of [a,a+PI/2])
          ribbon(x,z,angle,[[.025,0,.026,shade],[h*.79,.025,.073,stalk],
            [h+.043,.042,.065,grain],[h+.136,.065,0,grain]])
        continue
      }
      ribbon(x,z,a,[[.025,0,.014,shade],[h*.64,.025,.01,stalk],[h,.066,.006,stalk]])
      for(const sign of [-1,1])
        ribbon(x,z,a+sign*1.35,[[h*.22,0,.009,shade],[h*.67,.049,.027,stalk],[h*(.86+.04*sign),.14,0,stalk]])
      const u=x+.066*sin(a),v=z-.066*cos(a)
      for(const angle of [a,a+PI/2])
        ribbon(u,v,angle,[[h-.01,0,.009,stalk],[h+.055,.009,.023,grain],[h+.136,.024,0,grain]])
    }
  }
  const grain=new T.BufferGeometry()
  grain.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  grain.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  grain.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  grain.setIndex(indices)
  grain.computeVertexNormals()
  add('grain',grain,finish('reed'))

  if(far)return group
  const parts=[]
  function part(geometry,x,y,z,tint){
    const g=geometry.index?geometry.toNonIndexed():geometry
    const c=new T.Color(tint).multiplyScalar(.89+.2*rand())
    const colors=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3)c.toArray(colors,i)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    parts.push(g.translate(x,y,z))
  }
  const box=(x,y,z,w,h,d,c)=>part(new T.BoxGeometry(w,h,d),x,y,z,c)
  function rod(a,b,r,c){
    const x=new T.Vector3(...a),y=new T.Vector3(...b),axis=y.clone().sub(x)
    const g=new T.CylinderGeometry(r,r,axis.length(),6)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()))
    part(g,...x.lerp(y,.5).toArray(),c)
  }
  // Irrigation channels feed the beds along the edges of the north/south path.
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const x=.68*sx,z=2.2*sz
    box(x,.087,z,.105,.034,3,style<2?0x5d7975:iron)
    for(const side of [-1,1])box(x+.064*side,.091,z,.025,.086,3,style<2?oak:steel)
    if(style===1){
      let last
      for(const a of [.23,.51,.79,1.07,1.35]){
        const xx=sx*3.86*cos(a),zz=sz*3.86*sin(a)
        box(xx,.44,zz,.084,.88,.084,bark)
        if(last)for(const y of [.35,.72])rod([xx,y,zz],[last.x,y,last.z],.035,oak)
        last={x:xx,z:zz}
      }
    }
  }
  // The pad fits both a harvest basket and a hoe with a 1.32 m handle.
  const x=2,z=-1.9
  if(style<2){
    part(new T.CylinderGeometry(.31,.22,.52,14),x,.32,z,oak)
    for(let i=0;i<7;i++)
      part(new T.TorusGeometry(.23+i*.014,.015,4,14).rotateX(PI/2),x,.09+i*.08,z,flax)
    part(new T.SphereGeometry(.29,12,6).scale(1,.4,1),x,.57,z,flax)
    rod([1.62,.08,-1.49],[1.75,1.34,-1.86],.026,oak)
    box(1.62,.1,-1.4,.21,.045,.24,style?iron:0x82766c)
    if(style===1){
      rod([2.47,0,z],[2.47,1.67,z],.05,bark)
      rod([1.87,1.14,z],[3.07,1.14,z],.035,oak)
      part(new T.CylinderGeometry(.22,.29,.54,8),2.47,1,z,0x9a553e)
      part(new T.SphereGeometry(.16,10,7),2.47,1.45,z,flax)
      part(new T.CylinderGeometry(.29,.29,.04,12),2.47,1.58,z,bark)
      part(new T.CylinderGeometry(.12,.18,.15,12),2.47,1.66,z,oak)
    }
  }else{
    box(x,.16,z,.85,.3,.85,0x8c8275)
    rod([x,.32,z],[x,1.12,z],.12,steel)
    rod([x,.42,z],[.68,.42,z],.047,iron)
    rod([.68,.42,z],[.68,.084,z],.047,iron)
    if(style===2){
      // Lattice wind pump with a vane and pitched steel blades.
      for(const a of [-1,1])for(const b of [-1,1]){
        rod([x+.38*a,.3,z+.38*b],[x+.09*a,2.38,z+.09*b],.033,iron)
        rod([x+.38*a,.3,z+.38*b],[x-.23*a,1.35,z+.23*b],.017,steel)
        rod([x+.23*a,1.35,z+.23*b],[x-.09*a,2.38,z+.09*b],.017,steel)
      }
      box(x,2.38,z,.24,.14,.24,iron)
      rod([x,2.38,z+.26],[x,2.38,z-.73],.053,iron)
      box(x,2.38,z-.76,.035,.23,.38,0xad5943)
      part(new T.TorusGeometry(.53,.012,4,24),x,2.38,z+.23,steel)
      for(let i=0;i<12;i++)
        part(new T.BoxGeometry(.115,.486,.013).rotateY(.34).translate(0,.35,0).rotateZ(i*PI/6),x,2.38,z+.23,steel)
    }else{
      // Tilted photovoltaic array and separate sprinkler heads for each bed.
      const panel=(y,w,d,c)=>part(new T.BoxGeometry(w,.026,d).translate(0,y,0).rotateX(.39),x,1.55,z,c)
      rod([x,.95,z],[x,1.55,z],.047,iron)
      panel(0,1.28,.88,steel)
      panel(.022,1.23,.83,0x26415c)
      for(let i=-2;i<=2;i++)
        part(new T.BoxGeometry(.012,.012,.82).translate(.205*i,.04,0).rotateX(.39),x,1.55,z,steel)
      box(x,.84,z+.16,.32,.4,.21,0xcacfc4)
      for(const a of [-1,1])for(const b of [-1,1]){
        const u=.69*a,v=2.53*b
        rod([u,.12,v],[u,1.21,v],.025,iron)
        part(new T.CylinderGeometry(.073,.035,.086,8),u,1.235,v,steel)
        rod([u,1.25,v],[u+.18*a,1.29,v],.018,iron)
      }
    }
  }
  add('tools',mergeGeometries(parts),equipment)
  return group
}

export function continentalFarm(epoch=3){
  const style=epochStyle(epoch)
  if(!templates.has(style)){
    const near=plot(style),far=plot(style,true)
    for(const mesh of far.children){
      const pair=[near.getObjectByName(mesh.name).geometry,mesh.geometry]
      for(const geometry of pair)tiers.set(geometry,pair)
    }
    templates.set(style,near)
  }
  return templates.get(style).clone()
}

export function fieldDetail(node,distance,lite=false){
  const far=!!kernel.workshop_far(distance,lite,node.userData.fieldFar)
  if(node.userData.fieldFar===far)return
  node.userData.fieldFar=far
  for(const mesh of node.children){
    const pair=tiers.get(mesh.geometry)
    if(pair)mesh.geometry=pair[Number(far)]
  }
}
