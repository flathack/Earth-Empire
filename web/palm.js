import * as T from 'three'

// Feathered fronds for palms and ferns. U runs along the rib, V across it.
let paint
export function frondMaterial(){
  if(paint)return paint
  const w=256,h=64,data=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=Math.abs((y+.5)/h*2-1),k=4*(y*w+x)
    // Leaflets lean towards the tip. Their gaps widen to the margin.
    const comb=(u*30-v*3.1)%1,leaf=Math.abs((comb+1)%1-.5)*2
    const outline=Math.min(1,u*9)*(1-u**3.2)
    const solid=v<.055||v<outline&&leaf<.86-.36*v
    const tone=132+70*(1-leaf)+26*Math.sin(u*41+y)-(v<.055?34:0)
    data.set([tone*.97,tone,tone*.86,solid?255:0],k)
  }
  const map=new T.DataTexture(data,w,h)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  paint=new T.MeshLambertMaterial({map,alphaTest:.34,side:T.DoubleSide,vertexColors:true})
  paint.name='fronds'
  paint.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;')
  }
  return paint
}

// Each frond rises, arches and hangs under its own weight.
export function fronds(list,segments){
  const xyz=[],normal=[],uv=[],rgb=[],index=[]
  for(const {base,angle,lift,length,width,droop,color} of list){
    const c=Math.cos(angle),s=Math.sin(angle),start=xyz.length/3
    let out=0,up=0
    for(let i=0;i<=segments;i++){
      const t=i/segments,pitch=lift-droop*t*t*1.25-droop*.3*t
      if(i){out+=Math.cos(pitch)*length/segments;up+=Math.sin(pitch)*length/segments}
      const half=width*Math.sin(Math.PI*Math.min(1,.12+t*.88))**.6
      for(const side of [-1,0,1]){
        xyz.push(base.x+c*out-s*half*side,base.y+up-Math.abs(side)*half*.42,base.z+s*out+c*half*side)
        const n=new T.Vector3(-c*Math.sin(pitch)-s*side*.4,Math.cos(pitch)+.35,-s*Math.sin(pitch)+c*side*.4).normalize()
        normal.push(n.x,n.y,n.z)
        uv.push(t,.5+side*.5)
        const light=.72+.38*t
        rgb.push(color.r*light,color.g*light,color.b*light)
      }
      if(i)for(const j of [0,1]){
        const k=start+3*i+j
        index.push(k-3,k-2,k,k-2,k+1,k)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  for(const [name,data,size] of [['position',xyz,3],['normal',normal,3],['uv',uv,2],['color',rgb,3]])
    geometry.setAttribute(name,new T.Float32BufferAttribute(data,size))
  return geometry.setIndex(index)
}

export const isPalm=(id,climate)=>climate===3&&Math.abs(id)%7%2===1
const lean=id=>{const a=id%7*2.1;return [Math.cos(a),Math.sin(a)]}
export const palmTop=id=>5.6+.55*(Math.abs(id)%7)
export function palmStem(id,t){
  const [c,s]=lean(id),bend=(.5+.13*(id%7))*t*t
  return new T.Vector3(c*bend,palmTop(id)*t,s*bend)
}
export function palmCrown(id){
  const top=palmStem(id,1),list=[]
  let seed=id%7*97+31
  const random=()=>(seed=seed*16807%2147483647)/2147483647
  for(let i=0;i<15;i++){
    const young=i/14,color=new T.Color(0x5f8a2b).lerp(new T.Color(0xa2b04a),.25*random()+.35*young).multiplyScalar(.78+.3*random())
    list.push({base:top,angle:i*2.4+random()*.3,lift:-.1+1.25*young,length:2.5+.7*random()-.7*young**3,width:.42,droop:1.25-.35*young,color})
  }
  return [fronds(list,7),fronds(list.filter((_,i)=>i%5!==2),3)]
}
export function fern(){
  const list=[]
  for(let i=0;i<9;i++)list.push({base:new T.Vector3(),angle:i*2.4,lift:.95+.3*Math.sin(i*5),length:.95+.2*Math.sin(i*3),width:.17,droop:1.25,color:new T.Color(1,1,1)})
  return fronds(list,4)
}

// Ribbed columns with upturned arms, one unit high.
export function cactus(){
  const xyz=[],rgb=[],index=[],sides=10
  function column(path,radius){
    path.forEach((p,i)=>{
      const start=xyz.length/3,r=radius*(i===path.length-1?.12:i===path.length-2?.75:1)
      const next=path[Math.min(i+1,path.length-1)],last=path[Math.max(0,i-1)]
      const axis=next.clone().sub(last).normalize(),u=new T.Vector3(0,0,1).cross(axis)
      if(u.lengthSq()<.01)u.set(1,0,0)
      u.normalize()
      const v=axis.clone().cross(u)
      for(let j=0;j<sides;j++){
        const a=j*2*Math.PI/sides,rib=j%2?.82:1.08,q=p.clone().addScaledVector(u,Math.cos(a)*r*rib).addScaledVector(v,Math.sin(a)*r*rib)
        xyz.push(q.x,q.y,q.z)
        const tone=(j%2?.62:1.1)*(.75+.4*q.y)
        rgb.push(tone*.94,tone,tone*.82)
        if(i){
          const k=start+j,l=start+(j+1)%sides
          index.push(k-sides,k,l-sides,l-sides,k,l)
        }
      }
    })
  }
  const p=(x,y,z=0)=>new T.Vector3(x,y,z)
  column([p(0,-.05),p(0,.3),p(0,.6),p(0,.88),p(0,.97),p(0,1)],.085)
  column([p(0,.34),p(.14,.36),p(.24,.43),p(.26,.58),p(.26,.72),p(.26,.75)],.055)
  column([p(0,.46),p(-.12,.48,.05),p(-.2,.55,.08),p(-.21,.68,.08),p(-.21,.83,.08),p(-.21,.86,.08)],.05)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

// A cluster of broken ice, pale at the edges.
export function iceShards(){
  const xyz=[],rgb=[]
  for(let i=0;i<6;i++){
    const a=i*2.4,d=i?.34:0,h=i?.45+.2*Math.sin(i*4):1,r=i?.16:.25,lean=.28*d
    const tip=[Math.cos(a)*(d+lean),h,Math.sin(a)*(d+lean)]
    for(let j=0;j<5;j++){
      const ring=k=>{const b=k*2*Math.PI/5+i;return [Math.cos(a)*d+Math.cos(b)*r,-.06,Math.sin(a)*d+Math.sin(b)*r]}
      xyz.push(...ring(j+1),...ring(j),...tip)
      const t=.72+.3*(j%2)
      rgb.push(t*.62,t*.82,t,t*.62,t*.82,t,1,1.06,1.1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.computeVertexNormals()
  return geometry
}
