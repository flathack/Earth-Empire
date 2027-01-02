import * as T from 'three'
import {noise} from './planet-climate.js'

// The sea of a globe up close (#642). A chart around the camera holds the
// exact depth and the distance to the shore, independent of world size. The
// shader derives surf, wet sand, beds of weed and the colour of the water.
export const COAST_CELLS=192,COAST_SPAN=768
const N=COAST_CELLS,STEP=COAST_SPAN/N

// Beaches alternate with shingle. Values above .36 are sand.
export const shoreKind=(up,radius,seed)=>{
  const k=radius/95
  return .5+.62*(noise(up[0]*k,up[1]*k,up[2]*k,seed+401)-.5)*2
}
// Meadows of weed, kelp and coral below the surface.
export const weedKind=(up,radius,seed)=>{
  const k=radius/26
  return .62*noise(up[0]*k,up[1]*k,up[2]*k,seed+402)+.38*noise(up[0]*k*2.7,up[1]*k*2.7,up[2]*k*2.7,seed+403)
}

// Signed metres to the waterline, positive on land. Good near the shore,
// where the slope is nearly constant, and capped further away.
export function shoreDistance(height,slope){
  return Math.max(-90,Math.min(90,height/Math.max(.012,slope)))
}

// Distance to the waterline at a single point, independent of any chart.
export function shoreAt(at,radius,height){
  const h=height(...at),d=3/radius,i=Math.abs(at[1])>.9?0:1
  const axis=k=>{const p=[...at];p[k]+=d;const l=Math.hypot(...p);return height(p[0]/l,p[1]/l,p[2]/l)-h}
  const a=(i+1)%3,b=(i+2)%3
  // The steepest of three directions is close enough for a strip of sand.
  return shoreDistance(h,Math.max(Math.abs(axis(a)),Math.abs(axis(b)),Math.abs(axis(i)))/3)
}

// Sample the surface in small portions, so a pan never drops a frame.
// `height` takes a unit vector. Call `work` until it returns true.
export function chartJob(centre,radius,seed,height){
  const up=centre.clone().normalize()
  const east=new T.Vector3(0,Math.abs(up.y)>.94?0:1,Math.abs(up.y)>.94?1:0).cross(up).normalize()
  const north=new T.Vector3().crossVectors(up,east)
  const heights=new Float32Array(N*N),values=new Float32Array(4*N*N),p=new T.Vector3(),at=[0,0,0]
  let row=0
  function work(limit=Infinity){
    const until=performance.now()+limit
    while(row<N){
      for(let i=0;i<N;i++){
        p.copy(up).multiplyScalar(radius).addScaledVector(east,(i+.5-N/2)*STEP).addScaledVector(north,(row+.5-N/2)*STEP).normalize()
        const k=row*N+i,h=height(p.x,p.y,p.z)
        heights[k]=h
        // Only the seabed and the beach need the detail fields.
        if(h<14&&h>-60){
          p.toArray(at)
          values[4*k+2]=shoreKind(at,radius,seed)
          values[4*k+3]=weedKind(at,radius,seed)
        }
      }
      row++
      if(performance.now()>until)return false
    }
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const a=Math.max(0,i-1),b=Math.min(N-1,i+1),c=Math.max(0,j-1),d=Math.min(N-1,j+1),k=j*N+i
      const gx=(heights[j*N+b]-heights[j*N+a])/((b-a)*STEP),gz=(heights[d*N+i]-heights[c*N+i])/((d-c)*STEP)
      values[4*k]=heights[k]
      values[4*k+1]=shoreDistance(heights[k],Math.hypot(gx,gz))
    }
    return true
  }
  // Bilinear read at any direction, or null outside the chart.
  function read(point){
    if(!(point.dot(up)>0))return null
    const k=radius/point.dot(up),x=point.dot(east)*k/STEP+N/2-.5,z=point.dot(north)*k/STEP+N/2-.5
    const i=Math.floor(x),j=Math.floor(z)
    if(!(i>=0&&j>=0&&i<N-1&&j<N-1))return null
    const u=x-i,v=z-j,o=4*(j*N+i)
    return [0,1,2,3].map(c=>(values[o+c]*(1-u)+values[o+4+c]*u)*(1-v)+(values[o+4*N+c]*(1-u)+values[o+4*N+4+c]*u)*v)
  }
  return {up,east,north,values,work,read}
}

// Tileable: slopes of small waves (RG), their height (B) and the cell walls
// of foam and light on the seabed (A).
export function rippleMap(size=256){
  const wrap=v=>(v%size+size)%size,height=new Float32Array(size*size),cells=new Float32Array(size*size)
  const random=(i,j,k)=>{
    let n=Math.imul(i,1597334677)^Math.imul(j,3812015801)^Math.imul(k,958282321)
    n=Math.imul(n^n>>>15,0x7feb352d);n=Math.imul(n^n>>>13,0x846ca68b)
    return ((n^n>>>16)>>>0)/4294967296
  }
  const waves=[]
  for(let i=0;i<46;i++){
    const a=random(i,1,7)*6.283,f=3+Math.floor(20*random(i,2,7)**1.6)
    waves.push([Math.round(Math.cos(a)*f),Math.round(Math.sin(a)*f),random(i,3,7)*6.283,1/(f+2)])
  }
  for(const [u,v,phase,gain] of waves)for(let j=0;j<size;j++)for(let i=0;i<size;i++)
    // Sharper crests than troughs.
    height[j*size+i]+=gain*(1-2*Math.abs(Math.sin(Math.PI*(u*i+v*j)/size+phase/2)))
  // A fixed mean and spread, so the shader can use plain thresholds.
  let mean=0,spread=0
  for(const h of height)mean+=h/height.length
  for(const h of height)spread+=(h-mean)**2/height.length
  for(let k=0;k<height.length;k++)height[k]=(height[k]-mean)/Math.sqrt(spread)
  const grid=12,cell=size/grid
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    let first=9,second=9
    const x=i/cell,y=j/cell,cx=Math.floor(x),cy=Math.floor(y)
    for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
      const p=(cx+a+grid)%grid,q=(cy+b+grid)%grid
      const d=Math.hypot(cx+a+random(p,q,11)-x,cy+b+random(p,q,12)-y)
      if(d<first){second=first;first=d}else if(d<second)second=d
    }
    cells[j*size+i]=Math.max(0,1-(second-first)*2.3)
  }
  const data=new Uint8Array(4*size*size)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const k=j*size+i,dx=height[j*size+wrap(i+1)]-height[j*size+wrap(i-1)],dy=height[wrap(j+1)*size+i]-height[wrap(j-1)*size+i]
    data[4*k]=Math.max(0,Math.min(255,128+dx*150))
    data[4*k+1]=Math.max(0,Math.min(255,128+dy*150))
    data[4*k+2]=Math.max(0,Math.min(255,128+height[k]*46))
    data[4*k+3]=255*cells[k]
  }
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

export const seaUniforms=()=>({
  coast:{value:null},ripples:{value:null},coastSpan:{value:0},wind:{value:.3},
  coastUp:{value:new T.Vector3(0,1,0)},coastEast:{value:new T.Vector3(1,0,0)},coastNorth:{value:new T.Vector3(0,0,1)}
})

// Keep one finished chart on screen while the next one is being sampled.
export function coastChart(uniforms){
  const pack=new Uint16Array(4*N*N),texture=new T.DataTexture(pack,N,N,T.RGBAFormat,T.HalfFloatType)
  texture.magFilter=texture.minFilter=T.LinearFilter
  let job,chart,key
  return {
    clear(){job=chart=null;key=undefined;uniforms.coastSpan.value=0},
    read:point=>chart?.read(point)??null,
    get version(){return chart},
    update(centre,body,radius,seed,height){
      if(body===1){this.clear();return}
      const next=body+':'+radius+':'+seed
      if(next!==key){this.clear();key=next}
      uniforms.ripples.value??=rippleMap()
      const away=c=>!c||c.up.distanceTo(centre)*radius>130
      if(!job&&away(chart)||job&&job.up.distanceTo(centre)*radius>220)job=chartJob(centre,radius,seed+body,height)
      if(!job||!job.work(chart?2.5:24))return
      for(let i=0;i<pack.length;i++)pack[i]=T.DataUtils.toHalfFloat(job.values[i])
      texture.needsUpdate=true
      uniforms.coast.value=texture
      uniforms.coastUp.value.copy(job.up)
      uniforms.coastEast.value.copy(job.east)
      uniforms.coastNorth.value.copy(job.north)
      uniforms.coastSpan.value=COAST_SPAN
      chart=job
      job=null
    }
  }
}

// `seaState` fills one record per fragment. Distances and depths in metres.
export const seaShader=`
  uniform sampler2D coast,ripples;
  uniform vec3 coastUp,coastEast,coastNorth;
  uniform float coastSpan,wind;
  struct Sea{float on,height,shore,sand,weed,reach,run,front,swash;vec2 q;vec3 a,b;};
  // One face of a cube. The pattern stays put when the chart is renewed.
  vec2 facet(vec3 p,out vec3 a,out vec3 b){
    vec3 s=abs(p);
    if(s.x>s.y&&s.x>s.z){a=vec3(0,1,0);b=vec3(0,0,1);return p.yz;}
    if(s.y>s.z){a=vec3(1,0,0);b=vec3(0,0,1);return p.xz;}
    a=vec3(1,0,0);b=vec3(0,1,0);return p.xy;
  }
  Sea seaState(vec3 up,float radius,float time){
    Sea s;
    s.on=0.;
    if(coastSpan<=0.)return s;
    vec2 d=vec2(dot(up,coastEast),dot(up,coastNorth))/max(.2,dot(up,coastUp))*radius;
    s.on=1.-smoothstep(.40,.48,max(abs(d.x),abs(d.y))/coastSpan);
    if(s.on<=0.)return s;
    vec4 c=texture2D(coast,d/coastSpan+.5);
    s.height=c.x;s.shore=c.y;s.sand=smoothstep(.30,.44,c.z);s.weed=c.w;
    s.q=facet(up*radius,s.a,s.b);
    // Crests arrive every eight seconds. Slow noise bends them along the shore.
    float bend=texture2D(ripples,s.q/310.).b*1.5+texture2D(ripples,s.q.yx/74.).b*.3;
    s.reach=mix(.7,2.9,s.sand)*(.55+1.1*texture2D(ripples,s.q/57.+.31).b);
    s.front=time*.125+bend;
    float u=fract(s.front);
    s.run=s.reach*(u<.34?smoothstep(0.,.34,u):1.-smoothstep(.34,1.,u));
    s.swash=u;
    return s;
  }
  vec2 waveSlope(vec2 q,float time,out float crest){
    vec4 a=texture2D(ripples,q/67.+time*vec2(.0105,.0062)),b=texture2D(ripples,q.yx/23.+time*vec2(-.019,.0145));
    vec4 c=texture2D(ripples,q/7.3+time*vec2(.034,-.041)),d=texture2D(ripples,q.yx/2.4+time*vec2(-.07,-.055));
    crest=.45*a.b+.35*b.b+.2*c.b;
    float wild=.6+.9*wind;
    return wild*(.40*(a.rg-.5)+.46*(b.gr-.5)+.36*(c.rg-.5))+.20*(d.gr-.5);
  }
  // Cell walls, pulled out of their regular grid.
  vec2 stray(vec2 q){return q+2.6*(texture2D(ripples,q/15.).rg-.5)+1.1*(texture2D(ripples,q.yx/5.).gb-.5);}
  float lace(vec2 q,float time){
    q=stray(q);
    return .6*texture2D(ripples,q/5.2+.012*time).a+.5*texture2D(ripples,q.yx/2.1-.02*time).a;
  }
  // Seabed, water body, weed and surf. \`slope\` returns the surface.
  vec3 nearSea(Sea s,vec3 deep,float tropic,float cool,float time,float sun,out vec3 tilt){
    float crest;
    vec2 wave=waveSlope(s.q,time,crest);
    float depth=max(max(0.,-s.height),(s.run-s.shore)*.045);
    wave*=.25+.75*smoothstep(.0,2.2,depth);
    tilt=s.a*wave.x+s.b*wave.y;
    vec2 bent=s.q+wave*depth*1.6;
    vec4 near=texture2D(ripples,bent/11.);
    vec3 sand=mix(vec3(.50,.40,.24),vec3(.70,.63,.44),tropic)*(.86+.28*near.b);
    sand=mix(sand,vec3(.25,.255,.23)*(.7+.6*near.b),max(cool*.8,1.-s.sand));
    // Stones and weed on the seabed.
    float patchy=s.weed+.22*(near.b-.5);
    float meadow=smoothstep(.50,.60,patchy)*smoothstep(.7,1.8,depth)*(1.-smoothstep(9.,16.,depth));
    float strands=texture2D(ripples,bent/vec2(3.1,1.3)+wave*.3).b;
    vec3 weeds=mix(vec3(.045,.115,.03),vec3(.11,.075,.018),max(cool,smoothstep(.61,.69,s.weed+.14*(strands-.5))))*(.55+.95*strands);
    sand=mix(sand,weeds,meadow*.93);
    if(tropic>.25){
      float reef=smoothstep(.40,.34,patchy)*smoothstep(1.,2.,depth)*(1.-smoothstep(8.,13.,depth))*tropic;
      float head=texture2D(ripples,bent/6.3).a,hue=texture2D(ripples,bent/17.).b;
      vec3 coral=mix(mix(vec3(.80,.30,.20),vec3(.74,.58,.18),smoothstep(.42,.5,hue)),vec3(.66,.30,.42),smoothstep(.52,.6,hue));
      sand=mix(sand,coral*(.35+1.1*(1.-head)),reef*smoothstep(.75,.35,head));
    }
    vec2 loose=stray(bent);
    float net=texture2D(ripples,loose/7.1+time*.017).a*texture2D(ripples,loose.yx/5.3-time*.021).a;
    sand*=1.+(1.9*net-.22)*sun*(1.-smoothstep(1.,6.5,depth))*smoothstep(.1,.5,depth);
    vec3 clear=exp(-depth*mix(vec3(.50,.155,.125),vec3(.62,.25,.235),cool));
    vec3 body=mix(mix(vec3(.010,.125,.165),vec3(.004,.24,.26),tropic*(1.-smoothstep(4.,16.,depth))),vec3(.018,.082,.105),cool);
    body=mix(body,deep,smoothstep(9.,34.,depth));
    vec3 c=sand*clear+body*(1.-clear);
    c*=.86+.3*crest;
    // Breaking crests: a dense front, torn open behind it.
    float off=-s.shore,ph=fract(s.front+off/10.5);
    float lump=texture2D(ripples,s.q/83.+time*.0016).b;
    float lines=smoothstep(.50,1.,1.-ph+.1*(lump-.5))*(1.-smoothstep(9.,27.+14.*wind,off))*smoothstep(-.4,1.2,off)*smoothstep(.34,.52,lump+.3*wind);
    float web=lace(s.q,time);
    // A narrow bright crest, then froth that opens into strands.
    float torn=.92-.72*lines*lines+.25*(near.b-.5);
    float foam=lines<=0.?0.:max(smoothstep(torn,torn+.24,web)*smoothstep(0.,.25,lines)*.86,smoothstep(.90,.975,lines+.1*(web-.4)));
    // The film on the sand: a bright hem and a veil that dissolves.
    float hem=(s.run-s.shore);
    foam=max(foam,(1.-smoothstep(.10,.55+.2*web,hem))*smoothstep(.1,.5,web+.35)*.95);
    foam=max(foam,smoothstep(.55,.85,web)*(1.-smoothstep(.5,4.5,hem))*(1.-.7*s.swash)*.8);
    // Whitecaps in strong wind.
    foam=max(foam,smoothstep(.70,.80,crest+.12*wind)*smoothstep(.42,.8,web)*smoothstep(.35,.9,wind)*smoothstep(3.,9.,depth)*.7);
    return mix(c,vec3(.80,.86,.86),clamp(foam,0.,1.)*.93);
  }
  // Dry and wet beach. Returns the share that covers the ground below.
  float beach(Sea s,float tropic,float cool,float arid,vec3 gravel,inout vec3 ground){
    float ruffle=texture2D(ripples,s.q/19.).b-.5,fine=texture2D(ripples,s.q/3.7).b-.5;
    float width=mix(2.6,7.5+5.*arid,s.sand)*(1.-.35*cool)+5.*ruffle;
    float cover=1.-smoothstep(width-1.6,width+1.7,s.shore+2.6*fine);
    if(cover<=0.)return 0.;
    float speck=dot(gravel,vec3(.4,.4,.2));
    vec3 sand=mix(vec3(.60,.475,.29),vec3(.79,.70,.52),tropic)*(.80+.42*speck+.16*fine);
    vec3 shingle=gravel*mix(vec3(1.05,1.02,.96),vec3(.82,.86,.92),cool)*1.12;
    vec3 c=mix(shingle,mix(sand,vec3(.34,.325,.30)*(.7+.8*speck),cool*.7),s.sand);
    // Wind ripples on dry sand, a tide mark of weed and shells above the surf.
    c*=1.+.10*s.sand*sin(s.shore*5.2+9.*ruffle)*smoothstep(s.reach+1.,s.reach+2.4,s.shore);
    float mark=abs(s.shore-s.reach-.95-1.5*ruffle),litter=texture2D(ripples,s.q/2.7).b;
    c=mix(c,vec3(.10,.082,.035),(1.-smoothstep(.12,.42,mark))*smoothstep(.52,.66,litter)*.8);
    c=mix(c,vec3(.86,.82,.76),step(.88,litter)*(1.-smoothstep(1.,3.4,mark))*.7*s.sand);
    // Wet where the last wave has been, glossy right behind it.
    float wet=1.-smoothstep(s.reach-.1,s.reach+.75,s.shore);
    c*=1.-.44*wet;
    ground=mix(ground,c,cover);
    return cover;
  }
`
