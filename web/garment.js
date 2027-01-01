import * as T from 'three'

// One material for the complete character. Each vertex stores a roughness,
// a metal fraction and a response to the woven grain in joint coordinates.
export const finishes={
  cloth:[.94,0,1],leather:[.65,0,.26],metal:[.37,.78,.08],
  skin:[.59,0,.08],hair:[.84,0,.36],wood:[.73,0,.45]
}
// Two tileable normal maps in one linear texture. Store slopes so mip levels
// average towards a flat surface. RG = plain weave, BA = pebbled hide / pores.
function grainMap(){
  const n=128,linen=new Float32Array(n*n),hide=new Float32Array(n*n)
  let seed=317
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const index=(x,y)=>(x&(n-1))+n*(y&(n-1))
  const tau=Math.PI*2
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=tau*x/n,v=tau*y/n
    const warp=8*u+.21*Math.sin(3*v)+.14*Math.sin(v+u*4)
    const weft=8*v+.23*Math.sin(2*u)+.12*Math.cos(3*u-v)
    const over=.5+.46*Math.cos(warp)*Math.cos(weft)
    linen[index(x,y)]=over*Math.cos(2*warp)+(1-over)*Math.cos(2*weft)+.21*random()
    hide[index(x,y)]=random()
  }
  // Randomly spaced, rounded high spots with narrow creases in between.
  for(let i=0;i<740;i++){
    const cx=n*random(),cy=n*random(),radius=2+random()*5
    for(let y=Math.floor(cy-radius);y<=cy+radius;y++)for(let x=Math.floor(cx-radius);x<=cx+radius;x++){
      const cap=1-((x-cx)**2+(y-cy)**2)/(radius*radius)
      const j=index(x,y)
      hide[j]=Math.max(hide[j],cap*2)
    }
  }
  const channels=[[linen,0],[hide,2]]
  const bytes=new Uint8ClampedArray(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const offset=4*index(x,y)
    for(const [field,k] of channels){
      bytes[offset+k]=128+56*(field[index(x+1,y)]-field[index(x-1,y)])
      bytes[offset+k+1]=128+56*(field[index(x,y+1)]-field[index(x,y-1)])
    }
  }
  const map=new T.DataTexture(new Uint8Array(bytes.buffer),n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
let grain
const motion=`      if(freeEdge>0.){
        // The leg swing drives the trailing edge even in instanced crowds.
        float stride=getBoneMatrix(0.)[1].z-getBoneMatrix(3.)[1].z;
        float phase=windTime*3.2-freeEdge*3.6+position.x*9.+modelMatrix[3].x*.37+modelMatrix[3].z*.56;
        float wave=sin(phase)+.35*sin(phase*1.9+windTime);
        float flutter=freeEdge*(cape?1.:.34);
        transformed.x+=flutter*(.028*wave+.046*stride);
        transformed.z-=flutter*(.033+.022*wave+.135*abs(stride));
        transformed.y+=flutter*flutter*(.01+.017*wave+.048*abs(stride));
      }
`

// Preview GLBs share the human rig but have no fabric channel. Only move
// the outer skirt of civilian and clerical outfits, away from legs and hands.
const dressed=new WeakSet()
export function dressImported(skin){
  const mat=skin?.material
  if(!mat||dressed.has(mat)||!skin.userData.figureId)return
  dressed.add(mat)
  if(!/^(costume-|villager-|priest|prophet)/.test(skin.userData.figureId))return
  const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'-cloth'
  mat.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.windTime=windTime
    shader.vertexShader='uniform float windTime;\n'+shader.vertexShader.replace('#include <skinning_vertex>',`#include <skinning_vertex>
    #ifdef USE_SKINNING
      bool cape=false;
      float radius=length(position.xz*vec2(.72,1.));
      float freeEdge=(1.-smoothstep(.48,1.14,position.y))*smoothstep(.13,.21,radius)
        *smoothstep(.18,.35,position.y)*(1.-smoothstep(.32,.43,radius));
      if(skinIndex.x>6.)freeEdge=0.;
      ${motion}
    #endif`)
  }
  mat.needsUpdate=true
}
export const windTime={value:0}
export const surface=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
surface.onBeforeCompile=shader=>{
  shader.uniforms??={}
  shader.uniforms.windTime=windTime
  shader.uniforms.garmentGrain={value:grain??=grainMap()}
  const common='varying vec3 finishParams; varying vec3 localPoint; varying vec3 restNormal;\n'
  shader.vertexShader=common+'uniform float windTime; attribute vec3 finish;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nfinishParams=finish;localPoint=position;restNormal=normal;')
  shader.vertexShader=shader.vertexShader.replace('#include <skinning_vertex>',`#include <skinning_vertex>
    #ifdef USE_SKINNING
      bool cape=finish.z>1.5;
      float freeEdge=cape?1.-smoothstep(.59,1.36,position.y):
        (skinIndex.x==6. && finish.z>.8 ? 1.-smoothstep(.55,.93,position.y):0.);
${motion}
      finishParams.z=min(finishParams.z,1.);
    #endif`)
  shader.fragmentShader=common+'uniform sampler2D garmentGrain;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    vec3 footprint=fwidth(localPoint);
    float pixel=max(footprint.x,max(footprint.y,footprint.z));
    float fineFade=1.-smoothstep(.0008,.0018,pixel);
    float grainFade=1.-smoothstep(.0012,.0045,pixel);
    float foldFade=1.-smoothstep(.012,.036,pixel);
    float clothMask=step(.8,finishParams.z);
    // Long gathers fan out below the belt. Shorter diagonal creases
    // bunch up where the tunic is cinched. Heights are in metres.
    vec3 p=localPoint;
    float waist=1.-smoothstep(.04,.26,abs(p.y-1.01));
    float gather=sin(61.*p.x+34.*p.z+1.6*sin(9.*p.y+12.*p.z))
                +.63*sin(53.*p.z-36.*p.x+1.1*cos(13.*p.y+9.*p.x));
    float crease=sin(74.*p.y+4.*sin(9.*p.x+3.*p.z)+.68*gather);
    float drape=.0017*gather+.0026*waist*crease;
    float yarn=sin(38.*p.y+sin(21.*p.x))*sin(43.*(p.x-p.z))*foldFade;
    float wear=sin(201.*p.y+14.*sin(18.*p.z))*cos(131.*p.x)*(1.-smoothstep(.003,.009,pixel));
    // Material classes are separated by their existing finish parameters:
    // skin (.59,0,.08), hair (.84,0,.36), leather (.65,0,.26), metal (.37,.78,.08).
    float skinMask=(1.-step(.1,finishParams.y))*smoothstep(.54,.58,finishParams.x)*(1.-smoothstep(.61,.64,finishParams.x));
    float hairMask=(1.-step(.1,finishParams.y))*smoothstep(.80,.82,finishParams.x)*(1.-smoothstep(.86,.89,finishParams.x));
    float leatherMask=(1.-step(.1,finishParams.y))*smoothstep(.63,.64,finishParams.x)*(1.-smoothstep(.66,.68,finishParams.x));
    float metalMask=step(.5,finishParams.y);

    float skinPore=sin(localPoint.x*920.+localPoint.z*640.+sin(localPoint.y*780.))
      *sin(localPoint.y*1010.+localPoint.x*530.+cos(localPoint.z*870.));
    float skinMottle=sin(localPoint.x*47.+localPoint.z*33.+sin(localPoint.y*53.))*foldFade;
    float hairStrand=sin((localPoint.x*1.4+localPoint.z)*1280.+sin(localPoint.y*190.)*2.1)
      *sin(localPoint.y*410.+localPoint.x*330.);
    float leatherGrain=sin(localPoint.x*520.+sin(localPoint.y*430.))
      *sin(localPoint.y*610.+localPoint.z*370.);
    float metalBrush=sin(localPoint.y*940.+sin(localPoint.x*310.)*2.3)
      *sin(localPoint.x*220.+localPoint.z*180.);
    float grainHeight=.00009*hairMask*hairStrand+.00004*metalMask*metalBrush;
    diffuseColor.rgb*=1.+wear*.06*(finishParams.z+finishParams.y);
    diffuseColor.rgb*=1.+clothMask*(.027*yarn+11.*drape*foldFade);
    diffuseColor.rgb*=1.+skinMask*(skinPore*fineFade*.13+skinMottle*.045);
    diffuseColor.rgb*=1.+hairMask*(fineFade*(hairStrand*.16+.035*sin(localPoint.y*670.)));
    diffuseColor.rgb*=1.+leatherMask*leatherGrain*fineFade*.08;
    diffuseColor.rgb*=1.+metalMask*metalBrush*fineFade*.055;
    float roughnessFactor=clamp(finishParams.x+.025*yarn
      +skinMask*(.08+skinPore*fineFade*.09+skinMottle*.04)
      +hairMask*hairStrand*fineFade*.1
      +leatherMask*leatherGrain*fineFade*.09
      +metalMask*metalBrush*fineFade*.08,.23,1.);
  `).replace('#include <metalnessmap_fragment>','float metalnessFactor=finishParams.y;').replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    // The projected height gradient follows both the skinned and instanced
    // pose. Take derivatives before applying any screen-space LOD weights.
    vec3 dpdx=dFdx(localPoint),dpdy=dFdy(localPoint);
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 rx=cross(dy,normal),ry=cross(normal,dx);
    float det=dot(dx,rx);
    vec2 slope=vec2(dFdx(drape),dFdy(drape))*foldFade*clothMask;
    slope+=vec2(dFdx(grainHeight),dFdy(grainHeight))*fineFade;
    // Blend all three projections in rest space to avoid stretched threads
    // at the sides of limbs. Texture gradients are per metre of rest pose.
    if(grainFade>0. && clothMask+leatherMask+skinMask>0.){
      vec3 weight=restNormal*restNormal;
      weight/=max(dot(weight,vec3(1.)),.0001);
      float scale=16.+skinMask*25.;
      vec3 tile=localPoint*scale,tx=dpdx*scale,ty=dpdy*scale;
      vec4 gx=(textureGrad(garmentGrain,tile.zy,tx.zy,ty.zy)-128./255.)*weight.x;
      vec4 gy=(textureGrad(garmentGrain,tile.xz,tx.xz,ty.xz)-128./255.)*weight.y;
      vec4 gz=(textureGrad(garmentGrain,tile.xy,tx.xy,ty.xy)-128./255.)*weight.z;
      vec3 weave=vec3(gz.r+gy.r,gz.g+gx.g,gx.r+gy.g);
      vec3 pebble=vec3(gz.b+gy.b,gz.a+gx.a,gx.b+gy.a);
      vec3 grainSlope=(weave*(.37*clothMask)+pebble*(.42*leatherMask+.14*skinMask))*grainFade;
      slope+=vec2(dot(grainSlope,dpdx),dot(grainSlope,dpdy));
    }
    // Suppress singularities on edge-on triangles and collapsed joints.
    vec3 gradient=sign(det)*(rx*slope.x+ry*slope.y)/max(abs(det),1.e-12);
    normal=normalize(normal-gradient*inversesqrt(1.+3.*dot(gradient,gradient)));
  `)
}

const alloys=new Set([0x8e613b,0x64666a,0x66696c,0x7d7e76,0xc19653,0xb48b49,0x586069,0xb3b6ae,0x9c6d3c,0x87623c])
const hide=new Set([0x613b21,0x503321,0x35261b,0x604733,0x805431,0x6a462e])
export function finishFor(pigment,skin,hair){
  if(pigment===skin)return finishes.skin
  if(pigment===hair)return finishes.hair
  if(alloys.has(pigment))return finishes.metal
  return hide.has(pigment)?finishes.leather:finishes.cloth
}

export function decorate(shape,style,linen,side){
  const hem=0x5e4930, brass=0xb48b49, strap=0x503321
  // Bound neckline, slit and two ties.
  shape(hem,[[1.425,.134,.1],[1.447,.101,.082],[1.458,.082,.078]],32,.014)
  shape(linen,[[1.435,.128,.096],[1.443,.108,.089]],32,.02)
  for(const s of [-1,1]){
    shape(hem,[[1.297,.004,.004,s*.006,.143],[1.375,.007,.006,s*.014,.126],[1.429,.008,.006,s*.031,.096]],8)
    for(let i=0;i<3;i++){
      const y=1.338+.023*i
      shape(strap,[[y,.004,.004,-s*.014,.141-i*.006],[y+.021,.004,.004,s*.02,.133-i*.006]],6)
    }
  }
  // Folded hems and stitching above a worn lower edge.
  if(!style.ranged){
    for(const [y,color] of [[.648,hem],[.692,hem],[.7,linen]]){
      shape(color,[[y,.228,.174],[y+.006,.228,.174]],48,.044)
    }
  }
  const leather=0x613b21
  for(const y of [.976,1.031])shape(hem,[[y,.182,.137],[y+.006,.181,.137]],28)
  for(const s of [-1,1]){
    shape(brass,[[.982,.005,.006,s*.034,.14],[1.031,.005,.006,s*.034,.14]],8)
    shape(strap,[[.961,.011,.008,s*.096,.119],[1.046,.01,.007,s*.092,.114]],8)
  }
  for(const y of [.983,1.025])shape(brass,[[y,.036,.006,0,.14],[y+.006,.036,.006,0,.14]],12)
  // Soft leather purse with a folded flap and clasp on the free hip.
  if(!style.ranged){
    shape(leather,[[.837,.04,.04,.178*side,.036],[.86,.064,.08,.18*side,.032],
      [.94,.059,.087,.178*side,.026],[.994,.027,.049,.169*side,.024]],20,.024)
    shape(strap,[[.913,.04,.076,.209*side,.031],[.968,.05,.083,.192*side,.025],[1,.022,.046,.169*side,.018]],18)
    shape(brass,[[.9,.011,.012,.242*side,.036],[.926,.011,.012,.242*side,.036]],8)
  }
}

// Worn hide over split boards, a rawhide seam and a riveted boss. The
// underlying plank lines run through the paint, not the metal fittings.
export function shieldFace(gear,team){
  const r=gear==='pike'||gear==='halberd'?.225:.32
  const size=r-.018
  const xyz=[],rgb=[],indices=[]
  const pigment=new T.Color(team).multiplyScalar(.56)
  const leather=new T.Color(0x613b21),chalk=new T.Color(0xc8b486)
  const n=96,m=24
  for(let j=0;j<=m;j++)for(let i=0;i<n;i++){
    const t=j/m,angle=i*2*Math.PI/n
    const radius=.07+t*(size-.07),x=radius*Math.sin(angle),z=radius*Math.cos(angle)
    const cut=Math.abs(Math.sin((x+.017)*41))
    const grain=.45*Math.sin(244*x+1.6*Math.sin(36*z))+.32*Math.cos(23*z+193*x)+.23*Math.sin(526*x-75*z)
    const join=1-T.MathUtils.smoothstep(cut,0,.24)
    const wear=T.MathUtils.smoothstep(t*.64+.38*grain+.31*Math.cos(39*angle-32*t),.59,1.1)
    const band=(j===4||j===19||j===20)
    const c=pigment.clone().lerp(chalk,band?.83:0).lerp(leather,wear)
    c.multiplyScalar((1+.23*grain-.28*join)*(.8+.2*Math.sin(Math.PI*t)))
    xyz.push(x,.053-.016*t+.0014*(grain-join),z)
    rgb.push(c.r,c.g,c.b)
    const a=j*n+i,b=j*n+(i+1)%n
    if(j)indices.push(a-n,b-n,b,a-n,b,a)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  return geo
}
