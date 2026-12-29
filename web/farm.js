import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const {PI, sin, cos} = Math
const cache = new Map()
function generator(seed) {
  return () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
}

// Tileable variations in fibre colour, cut ends and surface relief.
function material(reeds) {
  const size=256, pixels=new Uint8Array(size*size*4), rand=generator(208)
  const fibres=Array.from({length:size},()=>rand())
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const u=x*2*PI/size,v=y*2*PI/size
    const strand=fibres[(x+Math.round(1.7*sin(v)+sin(v*3+sin(u*6))))&255]
    const grain=reeds ? .55*strand+.24*rand()+.21*(.5+.5*sin(u*13+sin(v))) :
      .51*rand()+.18*strand+.17*(.5+.5*sin(u*5+sin(v*8)))+.14*(.5+.5*cos(u*21+v*15))
    const shade=Math.round(87+167*grain)
    pixels.set([shade,shade,shade,255],(y*size+x)*4)
  }
  const map=new T.DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return new T.MeshStandardMaterial({vertexColors:true,map,bumpMap:map,bumpScale:reeds ? .026 : .012,
    roughness:.92,side:T.DoubleSide})
}

function add(group,geo,mat) {
  const mesh=new T.Mesh(geo,mat)
  mesh.castShadow=mesh.receiveShadow=true
  group.add(mesh)
}

function granary(){
  const group=new T.Group(), rand=generator(934), wood=[], straw=[]
  function part(geometry,color,x,y,z,rotation=0,roof=false){
    geometry.rotateY(rotation).translate(x,y,z)
    const rgb=[],c=new T.Color(color).multiplyScalar(.84+.27*rand())
    const {position,uv}=geometry.attributes
    for(let i=0;i<position.count;i++){
      const shade=.91+.16*rand()
      rgb.push(c.r*shade,c.g*shade,c.b*shade)
      if(roof)uv.setXY(i,uv.getX(i)*8,uv.getY(i)*.56)
    }
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    const batch=roof ? straw : wood
    batch.push(geometry.index ? geometry.toNonIndexed() : geometry)
  }
  function round(x,y,z,top,base,h,color,segments=12,roof=false) {
    part(new T.CylinderGeometry(top,base,h,segments),color,x,y,z,0,roof)
  }
  function beam(x,y,z,w,h,d,angle,color){
    part(new T.BoxGeometry(w,h,d),color,x,y,z,angle)
  }

  // Elevated clay-lined bin on staddles, with a timber lip and lashing hoops.
  round(0,.37,0,1.22,1.18,.16,0x6a462c,40)
  round(0,1.06,0,1.08,1.14,1.25,0xe5bd85,40)
  for(let i=0;i<18;i++){
    const a=2*PI*i/18,x=sin(a),z=cos(a)
    if(i%2===0){
      round(.93*x,.13,.93*z,.115,.147,.31,0x72583e,8)
      round(.93*x,.27,.93*z,.22,.21,.076,0xa89b80,9)
    }
    round(1.118*x,1.06,1.118*z,.038,.045,1.29,0x765135,7)
  }
  for(const y of [.5,.56,1.47,1.53]){
    round(0,y,0,1.172,1.172,.043,0x67452a,48)
  }
  for(let i=0;i<7;i++)beam((i-3)*.103,.99,1.17,.096,.81,.055,0,0x93633b)
  for(const x of [-.395,.395])beam(x,.985,1.16,.093,.88,.12,0,0x654127)
  for(const y of [.55,.7,1.26,1.416])beam(0,y,1.21,.86,.066,.088,0,0x694729)
  beam(.21,.98,1.25,.25,.06,.05,0,0x382a1b)
  for(const x of [-.29,.29])part(new T.BoxGeometry(.087,.084,.63).rotateX(.92),0x6a462c,x,.153,1.352)
  for(let i=0;i<3;i++)beam(0,.4-.156*i,1.32+.094*i,.81,.09,.16,0,0x745132)

  // Overlapping bundles leave uneven eaves around the lower rim.
  for(let i=0;i<5;i++){
    const base=1.575-i*.31,top=base-.38,y=1.69+i*.24
    const g=new T.CylinderGeometry(Math.max(.036,top),base,.34,112)
    const {position}=g.attributes
    for(let j=0;j<position.count;j++){
      const a=Math.atan2(position.getX(j),position.getZ(j))
      const scale=1+.016*sin(a*22)+.014*cos(a*37)
      position.setXYZ(j,position.getX(j)*scale,position.getY(j)+.026*sin(a*13)+.012*cos(a*41),position.getZ(j)*scale)
    }
    g.computeVertexNormals()
    part(g,0xd1a458,0,y,0,i*.7,true)
  }
  for(let i=0;i<96;i++){
    const a=2*PI*i/96
    const radius=1.473+.018*sin(a*22)+.014*cos(a*37)
    part(new T.CylinderGeometry(.019,.028,.154,5).rotateX(-.76),0xa07442,
      radius*sin(a),1.526+.023*sin(a*13)+.014*cos(a*41),radius*cos(a),a)
  }
  round(0,2.88,0,.074,.148,.31,0x9e7139,14,true)
  round(0,2.9,0,.12,.12,.045,0x624329,16)
  add(group,mergeGeometries(wood),material(false))
  add(group,mergeGeometries(straw),material(true))
  return group
}

function field(){
  const group=new T.Group(),rand=generator(802)
  const soil=new T.PlaneGeometry(3.2,3.2,88,26).rotateX(-PI/2)
  const earth=[],p=soil.attributes.position
  for(let i=0;i<p.count;i++){
    const ridge=.5+.5*cos(2*PI*p.getX(i)/.2+PI)
    const y=.013+.044*ridge+rand()*.015
    p.setY(i,y)
    const c=new T.Color(0x805436).multiplyScalar(.51+.45*ridge+.26*rand())
    earth.push(c.r,c.g,c.b)
    soil.attributes.uv.setXY(i,p.getX(i),p.getZ(i))
  }
  soil.setAttribute('color',new T.Float32BufferAttribute(earth,3))
  soil.computeVertexNormals()
  add(group,soil,material(false))

  const positions=[],colors=[],indices=[]
  function blade(x,z,w,a,levels){
    const dx=w*cos(a),dz=w*sin(a)
    for(let j=0;j<levels.length;j++){
      const [y,lean,width,color]=levels[j],n=positions.length/3
      for(const s of [-1,1]){
        positions.push(x+lean*sin(a)+s*dx*width,y,z-lean*cos(a)+s*dz*width)
        colors.push(color.r,color.g,color.b)
      }
      if(j>0)indices.push(n-2,n-1,n,n-1,n+1,n)
    }
  }
  for(let i=0;i<16;i++)for(let j=0;j<46;j++){
    const x=(i-7.5)*.19+(rand()-.5)*.068,z=(j-22.5)*.064+(rand()-.5)*.046
    const a=rand()*2*PI,h=.57+.23*rand()+.08*sin(x*3+z*2)
    const base=new T.Color(0x615121), stalk=new T.Color(0xb8a34d).multiplyScalar(.65+.45*rand())
    const grain=new T.Color(0xe4b65b).multiplyScalar(.65+.51*rand())
    blade(x,z,.009,a,[[.022,0,1,base],[h*.52,.012,.82,stalk],[h,.052,.57,stalk]])
    blade(x,z,.018,a+1.6,[[.06,0,.6,base],[h*.58,.039,1,stalk],[h*.77,.131,0,grain]])
    blade(x,z,.015,a-1.6,[[.14,0,.51,base],[h*.63,.04,1,stalk],[h*.91,.115,0,stalk]])
    const u=x+.052*sin(a),v=z-.052*cos(a)
    for(const angle of [a,a+PI*.5])
      blade(u,v,.021,angle,[[h-.01,0,.37,stalk],[h+.054,0,1,grain],[h+.119,0,.72,grain],[h+.16,0,0,grain]])
  }
  const crop=new T.BufferGeometry()
  crop.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  crop.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  crop.setIndex(indices)
  crop.computeVertexNormals()
  add(group,crop,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.83,vertexColors:true}))
  return group
}

export function farmModel(type) {
  if(type!=='granary' && type!=='farm')throw new Error('Unsupported farm model')
  if(!cache.has(type))cache.set(type,type==='granary'?granary():field())
  return cache.get(type).clone()
}
