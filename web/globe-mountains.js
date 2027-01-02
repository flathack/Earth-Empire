import * as T from 'three'
import {kernel,floatView} from './kernel.js'
import {dressLandmarks,MESA,VOLCANO} from './landmarks.js'
import {daylight,sightline} from './globe-surface.js'
import {aridity,climateAt,moisture,noise,tropics} from './planet-climate.js'

// Rust decides where mountains stand and closes their foot. The client
// gives them a shape that stays inside this circle.
export function mountains(id,radius,seed){
  const count=kernel.globe_mountains(id,radius,seed),rows=floatView(kernel.globe_mountain_ptr(),8*count).slice()
  return Array.from({length:count},(_,i)=>{
    const [x,y,z,shape,foot,rise,grain,dry]=rows.subarray(8*i,8*i+8)
    return {index:i,up:[x,y,z],shape,foot,rise,grain:grain%65536,dry:!!dry}
  })
}

const {sin,cos,atan2,hypot,min,max,abs,PI}=Math
const ease=v=>{const t=min(1,max(0,v));return t*t*(3-2*t)}
const CRATER=15,WALL=5
// Height in metres above the smooth sphere at local metres x and z.
export function profile({shape,foot,rise,grain}){
  const wave=(x,z,size,lane)=>2*noise(x/size+37.3,lane+.5,z/size+11.7,grain+lane)-1
  const edge=a=>foot*.6*(1+.13*wave(cos(a)*9,sin(a)*9,6,1)+.05*wave(cos(a)*9,sin(a)*9,2.2,2))
  const fall=shape===MESA?(grain%628)/100:null
  const pool=shape===MESA?(()=>{const d=edge(fall)+WALL+8.5;return [cos(fall)*d,sin(fall)*d]})():null
  function height(x,z){
    const d=hypot(x,z),a=atan2(z,x)
    if(shape===MESA){
      const rim=edge(a),wall=1-ease((d-rim)/WALL)
      const scree=1.7*(1-ease((d-rim)/10))*(1+wave(x,z,4,3))*(1-ease((d-.86*foot)/(.14*foot)))
      let h=scree+max(0,rise+.6*wave(x,z,17,4)*ease((rim-d)/8)-scree)*wall
      const along=x*cos(fall)+z*sin(fall),aside=abs(z*cos(fall)-x*sin(fall))
      if(along>0&&d<rim)h-=.5*(1-ease((aside-1)/1.6))*ease(along/4)
      const p=hypot(x-pool[0],z-pool[1])
      return h*(1-(1-ease((p-8)/5))*(1-wall))
    }
    const reach=foot*(.84+.13*wave(cos(a)*9,sin(a)*9,5,5)),t=max(0,1-d/reach)
    if(shape===VOLCANO){
      const c=max(0,1-max(d,CRATER)/reach),gully=sin(9*a+2*wave(x,z,20,6))
      return rise*c**1.3*(1+.06*gully*ease((d-CRATER)/12))-(d<CRATER?13*(1-(d/CRATER)**4):0)
    }
    // Ridges run down from the summit and split into ribs and gullies.
    const bend=.95*wave(x,z,24,7)*ease(d/22),ridge=1-abs(sin(2.5*(a+bend)+grain%7)),rib=1-abs(sin(6.5*(a-.6*bend)+grain%5)),rock=wave(x,z,7.5,8)
    const arm=ease(t*5)*ease(d/20)
    return max(0,rise*(t**1.25*(1-arm*(.34*(1-ridge)+.13*(1-rib)))+.06*rock*ease(t*3)))
  }
  return {height,edge,pool,fall}
}

const shading={vertexShader:`
  attribute vec4 trait;
  attribute float foot;
  varying vec4 kind;
  varying vec3 spot,facing,eye,body;
  varying float tall,footing;
  uniform float metres;
  void main(){
    kind=trait;
    spot=position;
    tall=position.y;
    footing=foot;
    body=(modelMatrix*vec4(0.,position.y,0.,1.)).xyz;
    facing=normalMatrix*normal;
    vec4 view=modelViewMatrix*vec4(position,1.);
    eye=-view.xyz;
    gl_Position=projectionMatrix*view;
  }`,
fragmentShader:`
  uniform sampler2D stone,grass,vision;
  uniform vec2 viewport,snowLines;
  uniform vec3 sunward;
  uniform vec4 nearby;
  uniform float metres,cycle,elapsed,flash;
  uniform mat3 normalMatrix;
  varying vec4 kind; // latitude sine, desert, rain forest, volcano
  varying vec3 spot,facing,eye,body;
  varying float tall,footing;
  ${daylight}${sightline}
  // Integers keep both sides of a lattice edge equal.
  float corner(vec2 p){
    uvec2 q=uvec2(ivec2(p)+65536);
    uint h=q.x*1597334677u^q.y*3812015801u;
    h=(h^(h>>15))*2246822519u;
    return float((h^(h>>13))&65535u)/65535.;
  }
  float cloudy(vec2 p){
    vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
    return mix(mix(corner(i),corner(i+vec2(1,0)),f.x),mix(corner(i+vec2(0,1)),corner(i+vec2(1,1)),f.x),f.y);
  }
  float crag(vec2 p){return cloudy(p/3.1)*1.1+cloudy(p/1.2)*.42+cloudy(p/8.)*1.6;}
  void main(){
    // Broken rock between the vertices of the mesh.
    vec2 q=spot.xz;
    float h0=crag(q),near=1.-smoothstep(130.,540.,length(eye)*metres);
    vec3 v0=normalize(facing),axis=normalize(mat3(viewMatrix)*body);
    float rocky=smoothstep(.02,.16,1.-dot(v0,axis));
    vec3 n=normalize(facing-normalMatrix*vec3(crag(q+vec2(.35,0.))-h0,0.,crag(q+vec2(0.,.35))-h0)*(.4+3.4*rocky)),v=normalize(eye),up=axis;
    vec3 light=cycle>0.?normalize(mat3(viewMatrix)*sunward):normalize(vec3(-.72,.45,.76));
    float steep=1.-clamp(dot(v0,up)*.7+dot(n,up)*.3,0.,1.),cliff=smoothstep(.05,.2,steep);
    vec3 scan=texture2D(stone,spot.xz/7.).rgb,wall=texture2D(stone,vec2(atan(spot.z,spot.x)*6.,spot.y/5.)).rgb;
    vec3 turf=texture2D(grass,spot.xz/13.).rgb;
    float rough=cloudy(spot.xz/6.)*.6+cloudy(spot.xz/1.9)*.4,cool=smoothstep(.58,.84,abs(kind.x));
    vec3 meadow=turf*mix(mix(vec3(.80,1.05,.72),vec3(.5,.92,.4),kind.z),vec3(.94,.98,.86),cool);
    meadow=mix(meadow,vec3(.50,.33,.165)*(.7+.9*scan.g),kind.y*.9);
    float bed=tall*.62+2.*cloudy(spot.xz/40.)+.6*rough,band=.5+(.16*sin(bed*1.1)+.1*sin(bed*2.9+1.3))*smoothstep(.2,.5,steep)*(1.+kind.y);
    vec3 rock=mix(scan,wall,cliff)*mix(vec3(1.,.95,.86),vec3(1.5,.86,.52),kind.y)*(.72+.5*band)+vec3(.03);
    rock=mix(rock,vec3(.07,.13,.035)*(1.+rough),kind.z*smoothstep(.45,.1,steep)*.7);
    vec3 land=mix(meadow,rock,max(cliff,smoothstep(.1,.38,tall/60.+.12*(rough-.5))*(1.-.6*kind.z)));
    float share=length(spot.xz)/kind.w;
    vec3 lava=vec3(0.);
    if(kind.w>1.){
      float ashes=1.-smoothstep(.58,.86,share+.2*rough);
      land=mix(land,(mix(scan,wall,cliff)*vec3(.36,.32,.31)+.012)*(.7+.5*band),ashes);
      // Five winding streams of different length leave the rim.
      float turn=atan(spot.z,spot.x),d=length(spot.xz),flowing=0.;
      for(int k=0;k<5;k++){
        float i=float(k),way=i*1.257+.5*sin(i*5.+kind.w)+.16*sin(share*13.+i*2.)+.06*sin(share*37.+i);
        float aside=abs(mod(turn-way+3.1416,6.2832)-3.1416)*d,end=.38+.36*fract(sin(i*7.3+kind.w)*43.7);
        flowing=max(flowing,(1.-smoothstep(.3,1.1+1.1*share,aside+rough))*(1.-smoothstep(end-.1,end,share)));
      }
      flowing*=smoothstep(11.,15.,d);
      float heat=.55+.45*cloudy(vec2(turn*9.,share*30.-elapsed*.3));
      lava=vec3(1.7,.3,.03)*flowing*heat+vec3(.2,.02,.002)*(1.-smoothstep(3.,14.,d));
    }
    float rime=kind.x<0.?snowLines.y:snowLines.x;
    float cold=abs(kind.x)+tall*(kind.w>1.?.0032:.0072)+.06*(rough-.5)-rime;
    float snow=smoothstep(-.03,.05,cold)*(1.-.75*smoothstep(.3,.62,steep))*(kind.w>1.?smoothstep(.3,.6,share):1.);
    land=mix(land,vec3(.52,.58,.64)*(.9+.16*rough),snow);
    float ice=smoothstep(.0,.1,cold)*cliff*smoothstep(.45,.7,cloudy(spot.xy/7.));
    land=mix(land,vec3(.33,.58,.74)*(.8+.4*band),ice*.5*cool*(1.-step(1.,kind.w)));
    float away=length(eye)*metres;
    land*=1.-.3*nearby.y*near;
    float height=dot(up,light),sun=max(0.,dot(n,light)),day=dayShare(height);
    if(cycle>0.)sun=mix(sun,max(sun,.34+.34*height),near*.6);
    // The camera looks straight down. Light from the upper left shows the relief.
    land*=mix(1.,.34+1.05*pow(max(0.,dot(n,normalize(up*.62+vec3(-.55,.56,0.)))),1.3),.35+.6*rocky);
    vec3 c=land*mix(nightTone(height,near)*(.72+.5*max(0.,dot(n,up))),(.25+1.25*sun*(1.-.4*nearby.z*near))*duskTone(height),day)+lava;
    c+=flash*near*vec3(.16,.18,.22);
    float rim=pow(1.-clamp(dot(n,v),0.,1.),3.)*.25;
    // The last metres fade into the surrounding ground.
    float part=length(spot.xz)/footing,foot=(1.-smoothstep(.6,.97,part))*mix(1.,smoothstep(.2,7.,tall),smoothstep(.3,.7,part));
    gl_FragColor=vec4(throughSight(c,smoothstep(900.,4200.,away),rim),foot);
    #include <colorspace_fragment>
  }`}

const RINGS=34,SPOKES=88
export function mountainShape(peak,radius,seed){
  const {height}=profile(peak),xyz=[],index=[],trait=[],foot=[]
  const moist=moisture(peak.up,seed),lat=abs(peak.up[1])
  const traits=[peak.up[1],aridity(lat,moist),tropics(lat,moist),peak.shape===VOLCANO?peak.foot:0]
  const put=(x,z,last)=>{
    const d2=x*x+z*z
    xyz.push(x,height(x,z)*(last?0:1)-d2/(2*radius)+.05-(last?.6:0),z)
    trait.push(...traits);foot.push(peak.foot)
  }
  put(0,0)
  for(let i=1;i<=RINGS;i++){
    // More rings on a cliff and around a crater.
    const t=i/RINGS,d=peak.foot*(peak.shape===MESA?(t<.3?t*1.4:t<.8?.42+(t-.3)*.66:.75+(t-.8)*1.25):t)
    for(let j=0;j<SPOKES;j++){
      const a=2*PI*(j+(i%2)/2)/SPOKES
      put(d*cos(a),d*sin(a),i===RINGS)
      const k=1+(i-1)*SPOKES+j,l=1+(i-1)*SPOKES+(j+1)%SPOKES
      if(i===1)index.push(0,l,k)
      else{
        const p=k-SPOKES,q=l-SPOKES
        if(i%2)index.push(p,q,k,q,l,k)
        else index.push(p,l,k,p,q,l)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('trait',new T.Float32BufferAttribute(trait,4))
  geometry.setAttribute('foot',new T.Float32BufferAttribute(foot,1))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

export function globeMountains(sphere,uniforms,sighted,grain,clock,software){
  const root=new T.Group()
  sphere.add(root)
  const material=new T.ShaderMaterial({...shading,uniforms,transparent:true})
  material.customProgramCacheKey=()=>'globe-mountain'
  let list=[],body,radius,seed
  const up=new T.Vector3(),axis=new T.Vector3(0,1,0)
  function clear(){
    for(const {group} of list)if(group)group.traverse(mesh=>{mesh.geometry?.dispose();if(mesh.material!==material)mesh.material?.dispose?.()})
    root.clear()
    list=[]
  }
  function load(id,nextRadius,nextSeed,enabled){
    if(body===id&&radius===nextRadius&&seed===nextSeed&&enabled===!!list.enabled)return
    clear()
    body=id;radius=nextRadius;seed=nextSeed
    if(enabled)list=mountains(id,radius,seed).map(peak=>({peak,at:new T.Vector3(...peak.up)}))
    list.enabled=enabled
  }
  function build(entry){
    const {peak}=entry,group=new T.Group(),shape=new T.Mesh(mountainShape(peak,radius,seed+body),material)
    group.position.copy(entry.at)
    group.quaternion.setFromUnitVectors(axis,entry.at)
    group.scale.setScalar(1/radius)
    shape.name='mountain'
    shape.castShadow=true
    shape.renderOrder=1
    group.add(shape)
    root.add(group)
    entry.group=group
  }
  // Lava, smoke and water are only worth drawing close by.
  function dress(entry){
    const {peak}=entry,{height,edge,pool,fall}=profile(peak),effects=new T.Group()
    entry.effects=effects
    entry.group.add(effects)
    if(peak.shape!==VOLCANO&&peak.shape!==MESA||body===1)return
    const climate=climateAt(peak.up,seed+body)
    if(peak.shape===MESA&&climate===2)return
    dressLandmarks(effects,[{index:0,x:0,z:0,shape:peak.shape,radius:peak.foot,rise:peak.rise,top:peak.rise,edgeAt:edge,
      fall:pool?{angle:fall,edge:edge(fall),x:pool[0],z:pool[1]}:null}],{climate,height,grain,clock,lite:software})
    effects.traverse(({material:paint})=>{if(paint)sighted(paint,uniforms,.3)})
  }
  return {load,list:()=>list,
    // `eye` is the camera in body axes.
    update(eye,metres){
      const distance=eye.length(),horizon=1/distance
      for(const entry of list){
        const size=(entry.peak.foot+entry.peak.rise)/radius
        up.copy(eye).sub(entry.at)
        const visible=entry.at.dot(eye)>1-2.5*size*distance&&up.length()<Math.max(6,2)&&entry.at.dot(eye)/distance>horizon-3*size
        if(visible&&!entry.group)build(entry)
        if(entry.group)entry.group.visible=visible
        if(!visible)continue
        const close=up.length()*radius<1500
        if(close&&!entry.effects)dress(entry)
        if(entry.effects)entry.effects.visible=close
      }
    },
    closed(point,margin){
      for(const {at,peak} of list)if(peak.dry&&at.distanceToSquared(point)<((peak.foot+margin)/radius)**2)return true
      return false
    },clear}
}
