import * as T from 'three'

// Trodden earth between a raised building pad and the meadow. It hides the
// levelling slab on gentle ground and fades into the terrain. On a steep side
// it drops inside the masonry, so the retaining wall stays visible there.
const rings=[0,.06,.2,.38,.6,.85,1.15],wall=.42
const shades={1:[.62,.63,.64],2:[1.22,1.04,.82],3:[.92,.78,.6]}
const materials=new Map()
function material(climate){
  if(!materials.has(climate)){
    const map=new T.TextureLoader().load(new URL('./terrain/grass_path_3_diff_1k.jpg',import.meta.url).href)
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    const mat=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.95,transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-4})
    mat.color.setRGB(...shades[climate]??[1.16,.96,.78])
    materials.set(climate,mat)
  }
  return materials.get(climate)
}

// Points on the edge of the pad with their outward directions.
export function outline(side,end,round){
  const points=[]
  if(round){
    const n=Math.max(24,Math.ceil(side*2*Math.PI/.35))
    for(let i=0;i<n;i++){
      const a=i/n*2*Math.PI
      points.push([side*Math.sin(a),end*Math.cos(a),Math.sin(a),Math.cos(a)])
    }
    return points
  }
  const corners=[[side,end],[side,-end],[-side,-end],[-side,end]]
  for(let k=0;k<4;k++){
    const [x0,z0]=corners[k],[x1,z1]=corners[(k+1)%4],length=Math.hypot(x1-x0,z1-z0)
    const nx=k===0?1:k===2?-1:0,nz=k===1?-1:k===3?1:0,n=Math.max(2,Math.ceil(length/.35))
    for(let i=0;i<=n;i++)points.push([x0+(x1-x0)*i/n,z0+(z1-z0)*i/n,nx,nz])
    // Round the corner with one diagonal step.
    points.push([x1,z1,Math.sign(x1)*Math.SQRT1_2,Math.sign(z1)*Math.SQRT1_2])
  }
  return points
}

export function apronShape({side,level,ground},end,round){
  const edge=outline(side,end,round),n=edge.length
  const position=[0,.012,0],color=[1,1,1,1],index=[]
  for(const [r,d] of rings.entries())for(const [x,z,nx,nz] of edge){
    const drop=level-ground(x,z),steep=drop>wall
    // Uneven reach, continuous around the pad.
    const reach=.72+.17*Math.sin(x*2.3+z*1.1)+.13*Math.sin(z*3.7-x*1.9)
    const u=x+nx*d*reach,v=z+nz*d*reach,slope=Math.min(1,d/Math.max(.2,drop*1.6))
    const earth=ground(u,v)-level+.018
    let y=Math.max(earth,.012-slope*(drop+.03))
    if(r<1)y=.012
    else if(steep)y=earth
    position.push(steep&&r===1?x-nx*.2:u,y,steep&&r===1?z-nz*.2:v)
    color.push(1,1,1,Math.max(0,1-Math.max(0,(d-.2)/.95)**.8))
  }
  for(let i=0;i<n;i++){
    const j=(i+1)%n
    index.push(0,1+i,1+j)
    for(let r=0;r+1<rings.length;r++){
      const a=1+r*n+i,b=1+r*n+j,c=a+n,d=b+n
      index.push(a,c,b,b,c,d)
    }
  }
  return {position,color,index}
}

export function soilApron(climate){
  const mesh=new T.Mesh(new T.BufferGeometry(),material(climate))
  mesh.name='soil-apron'
  mesh.receiveShadow=true
  mesh.raycast=()=>{}
  mesh.fit=(plan,end,round)=>{
    const {position,color,index}=apronShape(plan,end,round),uv=[]
    const s=Math.sin(plan.angle),c=Math.cos(plan.angle)
    for(let i=0;i<position.length;i+=3){
      const x=position[i],z=position[i+2]
      uv.push((plan.x+c*x+s*z)/2.1,-(plan.z-s*x+c*z)/2.1)
    }
    mesh.geometry.dispose()
    const geometry=mesh.geometry=new T.BufferGeometry()
    geometry.setIndex(index)
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(color,4))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.computeVertexNormals()
  }
  return mesh
}
