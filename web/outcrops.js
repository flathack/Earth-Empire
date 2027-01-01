import * as T from 'three'
import {scenery,sceneryMesh} from './scenery.js'

const {sin,cos,PI,abs,floor,max,min}=Math
const TAU=2*PI
const palettes={
  stone:[[143,140,130],[212,205,186],[122,117,105]],
  iron:[[76,71,68],[119,68,42],[177,98,57]],
  gold:[[109,100,86],[194,171,126],[248,177,49]],
}
const rocks=new Map(), surfaces=new Map()
function randomSource(seed) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

function lattice(){
  const rand=randomSource(18943)
  const grid=Float32Array.from({length:256*256},rand)
  function sample(x,y,n){return grid[(x&(n-1))+256*(y&(n-1))]}
  return (u,v,n)=>{
    const x=u*n,y=v*n,i=floor(x),j=floor(y)
    const fx=x-i, fy=y-j
    const a=fx*fx*(3-2*fx), b=fy*fy*(3-2*fy)
    return (1-b)*((1-a)*sample(i,j,n)+a*sample(i+1,j,n))
      + b*((1-a)*sample(i,j+1,n)+a*sample(i+1,j+1,n))
  }
}

function texture(data,size){
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

// Continuous, warped strata cross the fracture faces. Only the exposed
// ore conducts light like metal. The surrounding host rock stays matte.
function mineral(type){
  if(surfaces.has(type))return surfaces.get(type)
  const size=256,n=size*size, grain=lattice(),rand=randomSource(481)
  const [stone,rind,core]=palettes[type]
  const albedo=new Uint8Array(4*n), orm=new Uint8Array(4*n), normals=new Uint8Array(4*n)
  const height=new Float32Array(n)
  const smooth=T.MathUtils.smoothstep, mix=T.MathUtils.lerp
  for(let i=0;i<n;i++){
    const u=i%size/size,v=floor(i/size)/size
    const coarse=grain(u,v,4),m=grain(u,v,16),chips=grain(u,v,64),grit=rand()
    const offset=.48*coarse+.18*m+.075*chips+.017*grit
    const band=abs(sin(TAU*(u+v+offset)))
    const fault=abs(sin(TAU*(2*u-v+.14*m+.031*chips)))
    const width=.06+.24*grain(u+.28,v,8)+.09*(grit-.5)
    const surrounding=1-smooth(band,width,width+.21)
    const seam=(1-smooth(band,width*.45,width))*smooth(m+.4*coarse,.33,.79)
    const flecks=smooth(chips+.36*grit,.93,1.14)
    const ore=type==='iron'?max(flecks,seam*.83):max(flecks,seam)
    const crack=(1-smooth(fault,.003,.064))*.4
    const value=.53+.27*coarse+.21*m+.2*chips+.25*grit-crack
    for(let k=0;k<3;k++){
      const ground=mix(stone[k],rind[k],surrounding)
      albedo[4*i+k]=min(255,max(0,value*mix(ground,core[k],ore)))
    }
    albedo[4*i+3]=255
    const metal=type==='gold' ? .5*ore : type==='iron' ? .19*(1-surrounding) : 0
    orm.set([255,235-grit*31-metal*129,255*metal,255],4*i)
    height[i]=.27*m+.29*chips+.16*grit+.16*seam-.51*crack
  }
  for(let i=0;i<n;i++){
    const right=i%size===size-1?i-size+1:i+1
    const dx=(height[i]-height[right])*2.4, dy=(height[i]-height[(i+size)%n])*2.4
    const scale=127/Math.hypot(dx,dy,1)
    normals.set([128+scale*dx,128+scale*dy,128+scale,255],i*4)
  }
  const map=texture(albedo,size), properties=texture(orm,size)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshStandardMaterial({map,normalMap:texture(normals,size),
    metalness:1,roughness:1,metalnessMap:properties,roughnessMap:properties,vertexColors:true})
  surfaces.set(type,material)
  return material
}

// Intersect each face of a convex solid with a fracture plane. A sorted
// polygon of all intersection points closes the new exposed cut.
function fracture(faces,axis,offset){
  const next=[],edge=[]
  for(const face of faces){
    const clipped=[]
    for(let i=0;i<face.length;i++){
      const a=face[i],b=face[(i+1)%face.length]
      const da=a.dot(axis)-offset, db=b.dot(axis)-offset
      if(da<=0)clipped.push(a)
      if((da>0)!==(db>0)){
        const cut=a.clone().lerp(b,da/(da-db))
        clipped.push(cut)
        if(!edge.some(p=>p.distanceToSquared(cut)<1e-14))edge.push(cut)
      }
    }
    if(clipped.length>=3)next.push(clipped)
  }
  if(edge.length>=3){
    const center=edge.reduce((sum,p)=>sum.add(p),new T.Vector3()).divideScalar(edge.length)
    const u=edge[0].clone().sub(center).normalize(),v=axis.clone().normalize().cross(u)
    const angle=p=>Math.atan2(v.dot(p)-v.dot(center),u.dot(p)-u.dot(center))
    next.push(edge.sort((a,b)=>angle(a)-angle(b)))
  }
  return next
}

function geometry(seed){
  const rand=randomSource(3767+seed*179)
  const vertex=(x,y,z)=>new T.Vector3(x,y,z)
  const xyz=[],rgb=[],uv=[]
  const yaw=TAU*rand(),c=cos(yaw),s=sin(yaw)
  const box=[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1],
    [-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]].map(a=>vertex(...a))
  const solid=[[0,1,2,3],[7,6,5,4],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]]
    .map(face=>face.map(i=>box[i]))
  function block(x,z,rx,rz,h,angle,detail){
    // Work in a unit cube before transforming each chipped slab into its bed.
    let faces=solid
    for(let i=0;i<(detail?9:5);i++){
      const a=TAU*(i+rand()*.45)/(detail?9:5)
      const tilt=(rand()-.41)*.53
      faces=fracture(faces,vertex(sin(a),tilt,cos(a)),.63+rand()*.33)
    }
    for(let i=0;i<(detail?5:2);i++){
      const a=i*2.39+rand()
      faces=fracture(faces,vertex(sin(a),1.1+rand(),cos(a)),1.18+rand()*.49)
    }
    const tone=.79+rand()*.37
    function transform(p){
      const y=(p.y+1)*.56*h-.08
      const u=x+p.x*rx*cos(angle)+p.z*rz*sin(angle)+.11*y
      const v=z+p.z*rz*cos(angle)-p.x*rx*sin(angle)+.058*y
      return vertex(c*u-s*v,y,s*u+c*v)
    }
    for(const face of faces){
      const poly=face.map(transform)
      // Project across the dominant face to avoid smearing steep cuts.
      // Keep u + v constant along each geological layer at face boundaries.
      const normal=new T.Vector3().subVectors(poly[1],poly[0])
        .cross(new T.Vector3().subVectors(poly[2],poly[0])).normalize()
      const along=vertex(.35,.9,.66)
      const across=normal.clone().cross(along)
      if(across.lengthSq()<.05){
        across.copy(normal).cross(vertex(1,0,0))
        along.addScaledVector(normal.clone().cross(across),.57)
      }
      across.normalize().multiplyScalar(.69)
      const light=tone*(.89+.19*rand())
      for(let j=2;j<poly.length;j++){
        const a=poly[0],b=poly[j-1],d=poly[j]
        if(b.clone().sub(a).cross(d.clone().sub(a)).lengthSq()<1e-14)continue
        for(const p of [a,b,d]){
          const shade=light*(.38+.62*T.MathUtils.smoothstep(p.y,-.034,.43))
          xyz.push(p.x,p.y,p.z)
          rgb.push(shade,shade,shade)
          const u=p.dot(across),v=p.dot(along)*.5
          uv.push(v+u,v-u)
        }
      }
    }
  }
  block(-.21,-.19,.93,.694,1.58,.22,true)
  block(.41,.354,.82,.59,1.24,.19,true)
  block(-.51,.45,.62,.56,.967,-.22,true)
  for(let i=0;i<10;i++){
    const a=TAU*(i+.22*rand())/10,r=.94+rand()*.21
    block(r*cos(a),r*sin(a),.46+.14*rand(),.35+.24*rand(),.44+.48*rand(),a+.23*rand(),true)
  }
  for(let i=0;i<46;i++){
    const a=TAU*rand(),r=1.27+.54*rand(),size=.063+rand()**2*.235
    block(r*cos(a),r*sin(a),size,size*(.58+rand()*.54),.128+size*.92,TAU*rand(),false)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.computeVertexNormals()
  return geo
}

export function outcrop(type,id=0){
  if(!Object.hasOwn(palettes,type))throw new RangeError('Unknown mineral')
  const seed=Math.abs(id)%4,imported=scenery(type+'-'+seed)
  if(imported){
    const root=new T.Group(),mesh=sceneryMesh([...imported.values()][0],2)
    mesh.name='outcrop'
    root.add(mesh)
    return root
  }
  if(!rocks.has(seed))rocks.set(seed,geometry(seed))
  const root=new T.Group()
  const mesh=new T.Mesh(rocks.get(seed),mineral(type))
  mesh.name='outcrop'
  mesh.castShadow=mesh.receiveShadow=true
  root.add(mesh)
  return root
}
