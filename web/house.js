import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {epochStyle} from './epoch-style.js'

const {sin,cos,PI}=Math
const TAU=2*PI
const patterns=new Map()
const homes=new Map(),templates=new Map()

function sequence(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

// Metric UVs run along the stems and timber. For plaster use the same height
// field for diffuse variation and normal perturbation, with isotropic grain.
export function finish(kind){
  if(patterns.has(kind))return patterns.get(kind)
  const n=256,rand=sequence(894),field=new Float32Array(n*n)
  const grain=Float32Array.from({length:n},rand)
  const pigment=new Uint8Array(n*n*4),relief=new Uint8Array(n*n*4)
  for(let i=0;i<field.length;i++){
    const u=i%n,v=Math.floor(i/n),x=TAU*u/n,y=TAU*v/n
    const fiber=(u+Math.round(.88*sin(y*2+sin(x*4))+.45*sin(y*6+cos(x))))&255
    if(kind==='tile'){
      // Four terracotta channels per repeat. Darken under the overlapping lip.
      const col=u>>6,row=v>>6,t=(v%64)/64
      const firing=sin(13*col+47*row+2.7)
      field[i]=.32+.14*cos(x*4)+.19*t-.43*Math.exp(-32*t)
        +.095*firing+.14*rand()+.04*sin(x*9+sin(y*4))
    }else if(kind==='clay'){
      field[i]=.46*rand()+.17*sin(x*3+sin(y*4))+.13*cos(y*6+sin(x*5))
        +.11*sin(x*17+y*12)*cos(y*8)+.065*sin(x*59-y*34)
    }else{
      const k=kind==='reed'?1:2
      field[i]=.52*grain[Math.floor(fiber/k)] + .25*rand()+.17*cos(x*15+sin(y*2))
        +.096*sin(7*x+y)+.05*cos(3*y+sin(x*11))
    }
  }
  for(let i=0;i<field.length;i++){
    const h=field[i],scale=kind==='reed'?1.5:kind==='wood'?1.26:.88
    const dx=(field[i%n?i-1:i+n-1]-h)*scale
    const dy=(field[(i+n)%(n*n)]-h)*scale
    const f=127/Math.hypot(dx,dy,1)
    const value=T.MathUtils.clamp((kind==='clay'?157:107)+h*(kind==='clay'?114:154),38,255)
    pigment.set([value,value,value,255],i*4)
    relief.set([128+f*dx,128+f*dy,128+f,255],i*4)
  }
  function map(bytes){
    const t=new T.DataTexture(bytes,n,n)
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.generateMipmaps=true
    t.magFilter=T.LinearFilter
    t.minFilter=T.LinearMipmapLinearFilter
    t.anisotropy=4
    t.needsUpdate=true
    return t
  }
  const material=new T.MeshStandardMaterial({map:map(pigment),normalMap:map(relief),
    vertexColors:true,side:T.DoubleSide,roughness:kind==='wood' ? .77 : .95})
  patterns.set(kind,material)
  return material
}

const styles=[
  {clay:[0xe4c597,0xcead84,0xdac6a0],straw:[0xc9a058,0xd6ac60,0xbd9153],oak:0x875332,bark:0x583720,rush:0xa97c4b,ashlar:0x968671,cream:0xead8af,accent:0x8b7c68,metal:0x4a443c,solar:0x263d4c},
  {clay:[0xd4c8b1,0xc4b8a1,0xdcd1bb],straw:[0x8d816d,0x817665,0x998d78],oak:0x6f5039,bark:0x4a372a,rush:0x927453,ashlar:0x8d897f,cream:0xd9d2c0,accent:0x928887,metal:0x4a443c,solar:0x2a3b46},
  {clay:[0xc98c6c,0xbc7d5e,0xd09a7b],straw:[0x59616b,0x4e5660,0x656e79],oak:0x5f4334,bark:0x3e3029,rush:0x7b6a55,ashlar:0x77716a,cream:0xd0c6b5,accent:0xa45f47,metal:0x3f474b,solar:0x2c3d48},
  {clay:[0xd5d8d3,0xc5cac6,0xe0e3de],straw:[0x6e7c82,0x637177,0x79878d],oak:0x676562,bark:0x484c4e,rush:0x939b9c,ashlar:0x9ca3a4,cream:0xe4e6e1,accent:0x8d9797,metal:0x738086,solar:0x1f394b},
]
// A 4.8 × 4 m single-room dwelling. The 20 cm shell encloses 4.4 × 3.6 m.
// Keep the doorway, shutters and steps in metres independently of roof span.
function continental({variant,style,palette,add,panel,beam,jar,team,rand}){
  const {oak,bark,rush,ashlar,cream,accent,metal,solar}=palette
  const clay=palette.clay[variant],straw=palette.straw[variant]
  const side=variant===1?-1:1,door=-side*.92,window=side*1.04
  const frame=style===3?metal:bark
  const stone=(x,y,z,w,h,d,color=clay)=>panel(x,y,z,w,h,d,color,'clay')
  stone(0,.062,0,4.8,.156,4,ashlar)
  for(const s of [-1,1]){
    stone(s*2.3,1.33,0,.2,2.38,3.6)
    // Split the apron around the threshold. Each course has staggered joints.
    for(let i=0;i<10;i++){
      const x=(i-4.5)*.48
      if(s<0||Math.abs(x-door)>.73)stone(x,.141,s*1.96,.473,.28,.18,ashlar)
    }
    for(let i=0;i<8;i++)stone(s*2.36,.137,(i-3.5)*.485,.18,.27,.476,ashlar)
    for(const z of [-1.96,0,1.96]){
      panel(s*2.38,1.37,z,.154,2.4,.15,frame)
      if(style<2&&z)beam([s*2.44,1.56,z],[s*2.44,2.42,z*.55],.062)
    }
    for(const y of [.32,2.44])panel(s*2.4,y,0,.13,.14,4.17,frame)
    // Two recessed-looking side lights, shutters in the earlier styles.
    for(const z of [-.97,.97]){
      panel(s*2.41,1.47,z,.036,.89,.73,style<2?0x241d19:solar)
      for(const y of [.98,1.96])panel(s*2.46,y,z,.17,.1,.94,frame)
      for(const dz of [-.4,0,.4])panel(s*2.44,1.47,z+dz,.09,.91,.06,frame)
      if(style<2)for(let i=-2;i<=2;i++)
        panel(s*2.47,1.47,z+.14*i,.04,.84,.105,oak)
      else panel(s*2.46,1.46,z,.04,.047,.79,cream)
    }
    if(style===1)for(const z of [-1.98,1.98])for(let i=0;i<6;i++)
      stone(s*2.33,.47+.34*i,z,i%2?.34:.24,.31,i%2?.24:.34,ashlar)
  }
  stone(0,1.33,-1.9,4.8,2.38,.2)
  // Front panels span the gaps between a recessed window and the entry.
  const span=(a,b)=>stone(side*(a+b)/2,1.33,1.9,b-a,2.38,.2)
  span(-2.4,-1.36)
  span(-.48,.44)
  span(1.64,2.4)
  stone(door,2.35,1.9,.88,.34,.2)
  stone(window,.56,1.9,1.2,.84,.2)
  stone(window,2.27,1.9,1.2,.5,.2)
  panel(door,1.16,1.99,.88,2.04,.06,0x211710)
  for(let i=-3;i<=3;i++)panel(door+i*.12,1.149,2.043,.114,2.018,.038,i%2?oak:style===3?accent:0x98633d)
  for(const s of [-1,1]){
    panel(door+s*.5,1.17,2.01,.12,2.12,.19,frame)
    panel(window+s*.64,1.49,2.01,.1,1.09,.16,frame)
  }
  panel(door,2.24,2.02,1.29,.135,.21,frame)
  for(const y of [.39,1.91]){
    panel(door,y,2.08,.81,.079,.031,style===0?bark:metal)
    for(const s of [-1,1])beam([door+s*.35,y,2.09],[door+s*.35,y,2.12],.02,metal)
  }
  beam([door+.21,1.13,2.115],[door+.33,1.13,2.115],.026,0xd0a76c)
  beam([door+.33,1.13,2.115],[door+.33,1.13,2.05],.026,0xd0a76c)
  for(let i=0;i<2;i++)stone(door,.066,2.161+i*.32,1.18,.148,.318,ashlar)
  panel(window,1.5,1.925,1.21,1.06,.04,style<2?0x291e17:solar)
  for(const y of [.94,2.065])panel(window,y,2.005,1.47,.1,.24,frame)
  for(let i=-1;i<=1;i++)panel(window+i*.29,1.5,1.986,.046,1.06,.06,oak)
  panel(window,1.51,1.99,1.2,.047,.052,oak)
  if(style<2){
    for(const s of [-1,1]){
      const x=window+s*.987
      for(let j=-2;j<=2;j++)panel(x+j*.107,1.51,2.049,.101,1.03,.059,oak)
      for(const y of [1.14,1.87])panel(x,y,2.09,.52,.064,.043,bark)
    }
  }
  for(let i=-5;i<=5;i++){
    const x=window+i*.15,color=i%3===0?team:cream
    add('wood',new T.BoxGeometry(.149,.034,.65).rotateX(.34),color,x,2.199,2.33)
    panel(x,2.018,2.63,.149,.153,.022,color)
  }
  for(const s of [-1,1]){
    const x=window+s*.737
    beam([x,1.78,2.05],[x,2.091,2.61],.026,frame)
  }
  jar(window-.45,2.26,.184)
  jar(window-.11,2.28,.119)
  // Stacked winter fuel at one side, with the cut ends facing the street.
  if(style<3)for(let row=0;row<3;row++)for(let j=0;j<4-row;j++){
    const x=-side*(2.63+.159*j+row*.0795),y=.08+.14*row,z=1.6+.1*rand()
    beam([x,y,.27],[x,y,z],.081,bark)
    beam([x,y,z],[x,y,z+.009],.067,0xd3a473)
  }
  for(const s of [-1,1]){
    panel(0,2.44,s*2.02,4.95,.16,.13,frame)
    panel(0,2.44,s*2.092,4.7,.065,.019,team)
    if(style<2)for(let j=-5;j<=5;j++)panel(j*.41,2.44,s*2.108,.066,.066,.017,cream,'wood',PI/4)
  }
  if(style===3){
    stone(0,2.61,0,5.23,.21,4.49,accent)
    for(const s of [-1,1]){
      stone(s*2.53,2.82,0,.17,.24,4.49,cream)
      stone(0,2.82,s*2.16,4.89,.24,.17,cream)
    }
    // Raised photovoltaic racks face towards the street.
    for(const z of [-.88,.97]){
      for(const x of [-1.79,-.67,.45]){
        for(const dz of [-.56,.56])panel(x,2.83-dz*.18,z+dz,.86,.23-dz*.36,.07,metal)
        add('wood',new T.BoxGeometry(1.08,.06,1.52).rotateX(.18),solar,x,2.96,z)
        for(let i=-2;i<=2;i++)
          add('wood',new T.BoxGeometry(.021,.017,1.52).rotateX(.18),metal,x+.259*i,3,z)
      }
    }
    stone(1.78,3.04,.72,.86,.69,1.26,accent)
    for(let i=-4;i<=4;i++)panel(1.78,3.39,.72+.126*i,.78,.05,.083,metal)
    beam([1.98,2.7,-1.21],[1.98,4.05,-1.21],.036,metal)
    for(const y of [3.68,3.94])beam([1.47,y,-1.21],[2.46,y,-1.21],.022,metal)
    return
  }
  const pitch=[.7,.63,.49][style],angle=Math.atan(pitch),ridge=2.49+2.4*pitch
  for(const s of [-1,1]){
    // Close the gable up to the underside of both roof planes.
    for(let j=-14;j<=14;j++){
      const h=(2.4-Math.abs(j)*.165)*pitch
      panel(j*.165,2.49+h/2,s*1.955,.166,h,.103,j%3?oak:bark)
    }
    for(const d of [-1,1]){
      beam([0,2.49,s*2.04],[d*1.26,ridge-1.26*pitch,s*2.04],.071,bark)
      beam([d*2.81,ridge-2.81*pitch,s*2.28],[0,ridge,s*2.28],.094,oak)
    }
    panel(0,(2.49+ridge)/2,s*2.029,.13,ridge-2.49,.12,frame)
    // Overlapping thatch bundles or courses of slate. Each course reaches
    // under the next and can vary at the edge without a gap in the ridge.
    const rows=style===0?7:10,cols=style===0?41:22,step=2.8/rows,dz=4.62/cols
    for(let row=0;row<rows;row++)for(let j=0;j<cols;j++){
      const run=2.8-row*step,x=run-step*.5,depth=style===0?.139:.079
      const length=(step+.06+.037*rand())/Math.cos(angle)
      const g=new T.BoxGeometry(dz+.009,length,depth)
      const uv=g.attributes.uv
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*dz,uv.getY(i)*length)
      g.rotateY(PI/2).rotateZ(s*(PI/2-angle-.066))
      add('reed',g,straw,s*x,ridge-x*pitch+.064+.017*rand(),(j-(cols-1)/2)*dz)
    }
  }
  beam([0,ridge+.14,-2.39],[0,ridge+.14,2.39],.118,style?metal:bark)
  if(style===0){
    for(const z of [-2.15,-1.1,0,1.1,2.15]){
      for(const s of [-1,1])beam([s*2.81,ridge+.16-2.81*pitch,z],[0,ridge+.217,z],.043,bark)
      add('wood',new T.TorusGeometry(.129,.029,6,14),rush,0,ridge+.14,z)
    }
  }else{
    const x=side*1.12,h=ridge+(style===1?.49:.68)
    stone(x,h-.84,-.9,.54,1.68,.54,accent)
    for(const y of [h-.57,h-.24,h-.035])stone(x,y,-.9,.635,.09,.635,style===1?ashlar:metal)
    stone(x,h+.021,-.9,.39,.025,.39,0x211c1a)
  }
}

function build(variant,style=0,large=false){
  const team=Symbol('dyed'), dyed=[]
  const rand=sequence(6723+variant*1503)
  const palette=styles[style]
  const clay=palette.clay[variant],straw=palette.straw[variant]
  const {oak,bark,rush,ashlar,cream,accent,metal,solar}=palette
  const parts={clay:[],wood:[],reed:[]}
  const point=(...p)=>new T.Vector3(...p)
  function add(kind,g,color,x,y,z){
    const c=new T.Color(color===team?0xffffff:color).multiplyScalar(.885+.225*rand())
    const {position,uv}=g.attributes,rgb=[]
    g.translate(x,y,z)
    // Raise the lintel and eaves together. Keep the stone plinth, roof pitch,
    // ridge ornaments and ground-level props at their authored dimensions.
    if(!large)for(let i=0;i<position.count;i++){
      const h=position.getY(i)
      position.setY(i,h+.45*T.MathUtils.clamp((h-.32)/1.32,0,1))
    }
    g.computeVertexNormals()
    for(let i=0;i<position.count;i++){
      const glow=.59+.41*T.MathUtils.smoothstep(position.getY(i),0,.41)
      rgb.push(c.r*glow,c.g*glow,c.b*glow)
      uv.setXY(i,uv.getX(i)+x+.17*z,uv.getY(i)+y)
    }
    if(color===team)dyed.push([parts.wood.reduce((sum,p)=>sum+p.attributes.position.count,0),g.index?.count??position.count])
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    parts[kind].push(g.index?g.toNonIndexed():g)
  }
  function panel(x,y,z,w,h,d,color,kind='wood',rotation=0){
    const g=new T.BoxGeometry(w,h,d)
    const uv=g.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w,uv.getY(i)*h)
    add(kind,g.rotateZ(rotation),color,x,y,z)
  }
  function beam(p,q,r,color=oak){
    const a=point(...p),b=point(...q),axis=b.clone().sub(a)
    const g=new T.CylinderGeometry(r*.93,r,axis.length(),9)
    const uv=g.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*r*TAU,uv.getY(i)*axis.length())
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(point(0,1,0),axis.normalize()))
    add('wood',g,color,...a.lerp(b,.5).toArray())
  }
  function jar(x,z,size){
    const outline=[[0,0],[.57,0],[.87,.42],[1,1.08],[.92,1.4],[.51,1.68],
      [.48,1.85],[.63,1.89],[.62,2],[.39,2],[.36,1.72],[.79,1.21],[.29,.34],[0,.32]]
    add('clay',new T.LatheGeometry(outline.map(([r,y])=>new T.Vector2(size*r,size*y)),16),0xb0603e,x,0,z)
    for(const dy of [1.01,1.15])add('clay',new T.TorusGeometry(size,.009,5,16).rotateX(PI/2),cream,x,size*dy,z)
  }

  function assemble(){
    const root=new T.Group()
    for(const [kind,batch] of Object.entries(parts)){
      if(!batch.length)continue
      const mesh=new T.Mesh(mergeGeometries(batch),finish(kind))
      mesh.name=kind
      mesh.castShadow=mesh.receiveShadow=true
      root.add(mesh)
    }
    return {root,dyed}
  }
  if(large){
    continental({variant,style,palette,add,panel,beam,jar,team,rand})
    return assemble()
  }

  // A plinth of individually placed fieldstones keeps the daub off the soil.
  panel(0,.962,-.068,1.914,1.874,1.54,clay,'clay')
  for(const s of [-1,1]){
    for(let i=0;i<10;i++){
      const g=new T.IcosahedronGeometry(1,0).scale(.171,.125+rand()*.067,.142)
      g.rotateY(rand()*PI)
      add('clay',g,ashlar,(i-4.5)*.198,.099,s*.78-.068)
    }
    for(let i=0;i<7;i++){
      const g=new T.IcosahedronGeometry(1,0).scale(.145,.147,.171).rotateY(rand())
      add('clay',g,ashlar,s*.963,.082,(i-3)*.214-.068)
    }
    for(const z of [-.857,-.074,.715])beam([s*.948,.025,z],[s*.94,1.948,z],.063,bark)
    for(const y of [.256,1.793])beam([s*.948,y,-.934],[s*.948,y,.757],.061,bark)
    for(const z of [-.826,.697])beam([s*.963,1.307,z],[s*.965,1.791,z+(z>0?-.44:.44)],.038)
    // Slatted side vents and painted lintels.
    panel(s*.965,1.176,.298,.035,.426,.392,0x211711)
    for(let j=0;j<4;j++)beam([s*.998,.979,.14+j*.1],[s*.998,1.406,.14+j*.1],.017,oak)
    for(const y of [.953,1.405])beam([s*1.003,y,.046],[s*1.003,y,.535],.047,bark)
    const z=s*.786-.065
    if(style===3){
      panel(0,1.958,z+s*.04,1.72,.118,.04,cream,'clay')
      panel(0,1.958,z+s*.072,1.68,.06,.018,team)
    }else{
      for(let j=-10;j<=10;j++){
        const h=1.008-Math.abs(j)*.087
        panel(j*.088,1.843+h*.5,z,.091,h,.053,j%3?oak:bark)
      }
      beam([-.991,1.855,z],[.991,1.855,z],.083,bark)
      panel(0,1.855,z+s*.082,1.783,.085,.016,team)
      for(let j=-3;j<=3;j++)panel(j*.257,1.858,z+s*.093,.054,.054,.013,cream,'wood',PI/4)
      for(const d of [-1,1]){
        beam([0,1.866,z+s*.05],[d*.465,2.359,z+s*.054],.047,bark)
        beam([d*1.139,1.67,z+s*.195],[d*-.103,2.962,z+s*.19],.056,oak)
      }
    }
  }

  // Recessed door and shutter, peg hinges and a striped cloth at the porch.
  const entrance=variant===1 ? .32 : -.32,side=entrance<0?1:-1
  panel(entrance,.942,.718,.96,1.671,.039,0x2a1812)
  for(let i=0;i<7;i++)panel(entrance+(i-3)*.12,.924,.743,.114,1.568,.038,i%2?oak:0x98633d)
  for(const s of [-1,1])beam([entrance+.49*s,.048,.766],[entrance+.49*s,1.809,.766],.063,bark)
  for(const y of [.385,1.449]){
    beam([entrance-.406,y,.781],[entrance+.406,y,.781],.035,bark)
    for(const s of [-1,1])beam([entrance+s*.35,y,.774],[entrance+s*.35,y,.835],.015,0x31271b)
  }
  beam([entrance+.16,.93,.799],[entrance+.28,.93,.799],.026,0xd0a76c)
  for(let i=0;i<3;i++)panel(entrance,.037,.903+i*.151,.982,.093,.149,oak)
  panel(.499*side,1.172,.726,.405,.508,.054,0x251d16)
  for(let j=0;j<4;j++)panel((.339+j*.105)*side,1.17,.77,.069,.51,.027,oak)
  for(const y of [.899,1.435])beam([side*.232,y,.769],[side*.765,y,.769],.043,bark)
  for(let j=0;j<7;j++){
    const x=(.34+j*.092)*side
    add('wood',new T.BoxGeometry(.091,.027,.384).rotateX(.354),j%3===0?team:cream,x,1.503,.921)
    panel(x,1.372,1.098,.091,.143,.019,j%3===0?team:cream)
  }
  for(const x of [.312,.912]){
    beam([side*x,1.159,.733],[side*x,1.421,1.092],.025,bark)
  }
  jar(.58*side,1.007,.145)
  jar(.893*side,1.031,.109)
  for(let row=0;row<3;row++)for(let j=0;j<4-row;j++){
    const x=-side*(1.058+.118*j+row*.059),y=.068+.101*row,z=.415+.11*rand()
    beam([x,y,-.602],[x,y,z],.062,bark)
    beam([x,y,z],[x,y,z+.008],.049,0xd3a473)
  }

  // Rear drying rail and a woven shutter under the eaves.
  beam([0,.09,-.881],[0,1.884,-.88],.055,bark)
  for(const s of [-1,1]){
    beam([s*.94,.371,-.867],[s*.014,1.032,-.872],.041,oak)
    beam([s*.91,1.258,-.883],[s*.81,1.556,-1.106],.026,oak)
  }
  beam([-.853,1.568,-1.113],[.853,1.568,-1.113],.035,bark)
  panel(.475,1.252,-.853,.522,.456,.036,0x382316)
  for(let i=0;i<8;i++)panel(.475,1.048+.054*i,-.887,.556,.034,.033,rush)
  for(let i=0;i<5;i++){
    const x=-.74+i*.137
    panel(x,1.178,-1.119,.14,.807,.041,i%2===1?team:cream)
    panel(x,.84,-1.146,.14,.034,.014,bark)
    for(let j=0;j<3;j++)beam([x-.05+j*.05,.795,-1.13],[x-.048+j*.05,.698+rand()*.04,-1.14],.009,rush)
  }
  if(style===3){
    // Modern flat roof with parapet, solar field, heat pump and antenna.
    panel(0,2.02,-.068,2.18,.16,1.96,accent,'clay')
    for(const s of [-1,1]){
      panel(s*1.04,2.19,-.068,.12,.2,1.96,cream,'clay')
      panel(0,2.19,s*.926-.068,2.18,.2,.12,cream,'clay')
    }
    add('wood',new T.BoxGeometry(1.14,.052,.64).rotateX(-.22),solar,-.28,2.35,-.16)
    for(const dx of [-.38,0,.38])
      add('wood',new T.BoxGeometry(.036,.026,.67).rotateX(-.22),metal,-.28+dx,2.387,-.16)
    panel(.62,2.23,.46,.36,.26,.42,accent,'clay')
    panel(.62,2.365,.46,.29,.025,.34,metal,'clay')
    beam([.74,2.1,-.42],[.74,3.04,-.42],.022,metal)
    for(const y of [2.67,2.86])beam([.55,y,-.42],[.93,y,-.42],.012,metal)
    beam([.66,3.02,-.57],[.74,3.04,-.42],.009,metal)
    beam([.82,3.02,-.27],[.74,3.04,-.42],.009,metal)
  }else{
    // Bundled reed courses with individual cut ends and a lashed ridge pole.
    for(const s of [-1,1])for(let row=0;row<6;row++){
      const run=1.165-row*.199
      for(let j=0;j<41;j++){
        const z=-1.071+j*.05,tip=run+.044*(rand()-.5)
        const length=(tip-run+(row===5 ? .177 : .306))*Math.SQRT2
        const g=new T.BoxGeometry(.053,length,.106)
        const uv=g.attributes.uv
        for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.055+.153*row,uv.getY(i)*length)
        g.rotateY(PI/2).rotateZ(s*PI/4)
        const x=tip-length/Math.sqrt(8)
        add('reed',g,straw,s*x,2.87-x+.013*row+.013*sin(j*4+row*.39),z)
      }
    }
    beam([0,3.004,-1.147],[0,3.004,1.052],.092,bark)
    for(const z of [-1.019,-.528,-.088,.368,.907]){
      for(const s of [-1,1])beam([s*1.149,1.768,z],[s*-.084,3.073,z],.033,bark)
      for(const dz of [0,.029])add('wood',new T.TorusGeometry(.098,.019,6,14),rush,0,3.005,z+dz)
    }
    if(style===1){
      // Stone quoins and a masonry chimney over the medieval thatch.
      for(const sx of [-1,1])for(const z of [-.857,.715])for(const y of [.38,.78,1.18,1.58])
        panel(sx*.985,y,z,.13,.17,.13,ashlar,'clay')
      panel(-.62,2.68,-.4,.34,1.25,.34,accent,'clay')
      panel(-.62,3.34,-.4,.41,.12,.41,accent,'clay')
      panel(-.62,3.44,-.4,.25,.1,.25,metal,'clay')
    }else if(style===2){
      // Brick chimney, iron bands and two roof ventilators.
      panel(.68,2.8,-.42,.38,1.46,.38,accent,'clay')
      for(const y of [2.72,3.18,3.44])panel(.68,y,-.42,.42,.055,.42,metal,'clay')
      panel(.68,3.56,-.42,.46,.12,.46,metal,'clay')
      panel(.68,3.66,-.42,.3,.08,.3,0x303437,'clay')
      for(const z of [-.56,.32]){
        panel(-.32,2.76,z,.28,.2,.32,metal,'clay')
        panel(-.32,2.89,z,.34,.045,.38,0x31383b,'clay')
      }
    }
  }

  return assemble()
}

export function houseModel(team,id=0,epoch=3,housing=0){
  const style=epochStyle(epoch),variant=Math.abs(id)%3,large=housing===1
  const templateKey=variant+':'+style+':'+large,key=team+'-'+templateKey
  if(!homes.has(key)){
    if(!templates.has(templateKey))templates.set(templateKey,build(variant,style,large))
    const {root,dyed}=templates.get(templateKey)
    const home=root.clone(),wood=home.getObjectByName('wood')
    // Share roof, masonry, UVs and vertex buffers across players. Only
    // dyed timber ornaments and cloth need a different colour attribute.
    const original=wood.geometry
    wood.geometry=new T.BufferGeometry()
    for(const [name,attr] of Object.entries(original.attributes)){
      wood.geometry.setAttribute(name,name==='color'?attr.clone():attr)
    }
    const color=wood.geometry.attributes.color,tint=new T.Color(team)
    for(const [start,count] of dyed)for(let i=start;i<start+count;i++){
      const shade=color.getX(i)
      color.setXYZ(i,tint.r*shade,tint.g*shade,tint.b*shade)
    }
    homes.set(key,home)
  }
  return homes.get(key).clone()
}
