import * as T from 'three'

const {PI,sin,cos,sqrt,abs,max,min,exp}=Math
const TAU=2*PI
const blend=T.MathUtils.lerp
const ramp=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)
const bell=(x,w)=>exp(-(x*x)/(w*w))
const color=value=>new T.Color(value)

// All landmarks are in millimetres. A periodic grid wraps without duplicating
// the seam. Adjacent patches retain their own normals at anatomical creases.
function surface(){
  const xyz=[],rgb=[],indices=[],expression=[]
  function patch(columns,rows,point,wrap=false,flip=false,cap=null){
    const first=xyz.length/3, stride=columns+(wrap?0:1)
    for(let j=0;j<=rows;j++)for(let i=0;i<stride;i++){
      const [x,y,z,c,weight]=point(i/columns,j/rows,i,j)
      if(weight)expression.push([xyz.length/3,weight])
      xyz.push(x*.001,y*.001,z*.001)
      rgb.push(c.r,c.g,c.b)
      if(!j||(!wrap&&i===columns))continue
      const a=first+(j-1)*stride+i,b=first+(j-1)*stride+(i+1)%stride
      if(flip)indices.push(a,b+stride,b,a,a+stride,b+stride)
      else indices.push(a,b,b+stride,a,b+stride,a+stride)
    }
    if(cap){
      // A fan closes the distal ring without a collapsed strip at the pole.
      const [x,y,z,c]=cap.point,center=xyz.length/3,start=first+cap.row*stride
      xyz.push(x*.001,y*.001,z*.001)
      rgb.push(c.r,c.g,c.b)
      for(let i=0;i<stride;i++){
        const a=start+i,b=start+(i+1)%stride
        if(flip===!!cap.row)indices.push(b,a,center)
        else indices.push(a,b,center)
      }
    }
  }
  function finish(){
    const geo=new T.BufferGeometry()
    geo.setIndex(indices)
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    if(expression.length)geo.userData.expression=expression
    geo.computeVertexNormals()
    return geo
  }
  return {patch,finish}
}

// Smooth interpolation through jaw, cheekbone, brow and cranium sections.
// Each entry gives elevation relative to the eyes, half-width, front, back.
const sections=[
  [-106,2,83,78],[-102,21,98,39],[-96,36,103,7],[-87,46,103,-13],
  [-75,58,99,-29],[-64,65,101,-43],[-51,71,102,-59],[-31,77,99,-76],
  [-12,80,97,-89],[0,80,98,-95],[16,80,102,-103],[34,82,103,-109],
  [57,83,99,-114],[79,81,92,-114],[100,75,78,-108],[120,59,55,-94],
  [135,39,26,-72],[143,17,-4,-45],[145,.5,-23,-24]
]
// Twelve adult faces share the neck socket and eye plane. Jaw breadth, brow
// relief and feature spacing stay independent of pigmentation and wardrobe.
const profiles=[
  {jaw:-.056,chin:0,brow:6.1,cheek:7.7,eye:32,tilt:.95,bridge:11,nose:17.5,mouth:51,iris:0x4a3926},
  {jaw:0,chin:1,brow:5.7,cheek:7.4,eye:31,tilt:1.6,bridge:10,nose:17,mouth:48,iris:0x645439},
  {jaw:.056,chin:2,brow:6.4,cheek:7.9,eye:33,tilt:.6,bridge:12,nose:17.5,mouth:52,iris:0x32271f},
  {jaw:-.084,chin:-3,brow:4.3,cheek:9.1,eye:32,tilt:1.9,bridge:12,nose:14.5,mouth:53,iris:0x39251a},
  {jaw:-.028,chin:-2,brow:4.5,cheek:8.4,eye:30,tilt:1.3,bridge:9,nose:15,mouth:46,iris:0x596157},
  {jaw:.024,chin:3,brow:6.8,cheek:6.6,eye:31,tilt:.25,bridge:11,nose:19,mouth:50,iris:0x554634},
  {jaw:.038,chin:1,brow:5.2,cheek:8.7,eye:30,tilt:1.75,bridge:10,nose:15,mouth:49,iris:0x3c291e},
  {jaw:-.07,chin:2,brow:6.5,cheek:7.8,eye:32,tilt:.5,bridge:12,nose:18,mouth:52,iris:0x536060},
  {jaw:-.012,chin:-2,brow:4.7,cheek:9.4,eye:33,tilt:1.2,bridge:9,nose:16,mouth:54,iris:0x654425},
  {jaw:.012,chin:0,brow:5.4,cheek:7.5,eye:31,tilt:.75,bridge:11,nose:17,mouth:47,iris:0x36211c},
  {jaw:-.042,chin:-1,brow:4.9,cheek:8,eye:32,tilt:2,bridge:10,nose:15.5,mouth:50,iris:0x585233},
  {jaw:.07,chin:2,brow:6.3,cheek:7.2,eye:33,tilt:.8,bridge:11,nose:17,mouth:51,iris:0x482d1c}
]
function skull(h,profile){
  let i=1
  while(i<sections.length-1&&sections[i][0]<h)i++
  const a=sections[i-1],b=sections[i],prev=sections[max(0,i-2)],next=sections[min(i+1,sections.length-1)]
  const t=(h-a[0])/(b[0]-a[0])
  function coord(k){
    const m=(b[k]-prev[k])/(b[0]-prev[0])*(b[0]-a[0])
    const n=(next[k]-a[k])/(next[0]-a[0])*(b[0]-a[0])
    return blend(a[k],b[k],t*t*(3-2*t))+t*(1-t)*((1-t)*m-t*n)
  }
  return [coord(1)*(.956+profile.jaw*bell(h+57,65)),coord(2)+profile.chin*bell(h+90,22),coord(3)]
}

export function head(skin,hair,id=0,helmet=false,style=Math.abs(id)%6){
  const {patch,finish}=surface()
  const index=Math.abs(id)%profiles.length,profile=profiles[index],variant=index%6
  const skinTone=color(skin),hairTone=color(hair)
  const {eye:eyeX,bridge}=profile
  const iris=color(profile.iris)
  // Keep the lip pigment relative to the complexion in linear colour.
  const lip=skinTone.clone().multiply(color(0xffb5ad)).lerp(color(0x882f2d),.18)
  const fullness=[.91,.96,1.14,1.24,1.04,.87][variant]
  const wing=[10.8,9.3,12.4,13.2,9.6,11.3][variant]
  const archHeight=[5.7,6.1,4.2,7.3,6.7,5.1][variant]
  const pink=skinTone.clone().lerp(color(0xbb6554),.33)
  const beard=style===0||style===2||style===5
  const tied=style===3,braided=style===4,grey=style===5

  function face(x,h){
    const [width,front,back]=skull(h,profile)
    const a=abs(x), q=a/width, mid=(front+back)*.5
    const base=mid+(front-mid)*sqrt(max(0,1-q*q))
    // Brow relief, shallow orbits, malar pads, chin cleft and philtrum.
    const orbit=bell(a-eyeX,21)
    const brow=orbit*(profile.brow*bell(h-13,8)-6*bell(h,9))
    const cheek=profile.cheek*bell(a-44,22)*bell(h+19,19)-2.5*bell(a-53,16)*bell(h+48,20)
    const jaw=4.8*bell(a-24,24)*bell(h+62,22)-1.9*bell(a,5)*bell(h+90,5)
    const muzzle=4.1*bell(a,23)*bell(h+53,18)+1.4*bell(a-4,2.4)*bell(h+46,9)
    const nose=bell(x,bridge)*(12*bell(h+16,26)+profile.nose*bell(h+28,11))
      +10.8*bell(a-wing,6.6)*bell(h+34,6.5)+3.6*bell(a,4)*bell(h+36,5)
    return base+(brow+cheek+jaw+muzzle+nose)*(1-ramp(q,.82,1))
  }

  function complexion(x,h){
    const a=abs(x), eye=bell(a-eyeX,22)*bell(h,12)
    const blush=bell(a-44,19)*bell(h+19,16)+.65*bell(x,13)*bell(h+29,11)
    const crease=bell(a-16+(.34*(h+33)),2.8)*bell(h+49,16)
    const under=bell(a,16)*bell(h+39,3.8)
    const shade=1-.34*eye-.11*crease-.35*under-.24*bell(h+105,9)-.13*bell(a-eyeX,18)*bell(h+8,3.8)
    const pigment=skinTone.clone().lerp(pink,blush*.74).multiplyScalar(shade)
    if(grey){
      const orbit=bell(a-eyeX,19)*bell(h+12+.006*(a-eyeX)**2,2.4)
      const temple=bell(a-eyeX-20,9)*bell(h+5-.32*(a-eyeX-18),2.3)
      const forehead=bell(x,42)*(bell(h-32-2*cos(.1*x),3.7)+bell(h-42-2*cos(.11*x),3.8))
      pigment.multiplyScalar(1-.17*orbit-.18*temple-.089*forehead-.14*crease)
    }
    if(beard){
      const edge=-79+.63*a+2*sin(.122*a)+21*ramp(a,54,71)
      const stubble=(1-ramp(h,edge-5,edge+7))*ramp(a,13,28)
      const chin=1-ramp(h,-91,-73)
      const tint=style===0 ? .86 : .52
      pigment.lerp(hairTone,max(stubble,chin)*tint)
    }
    return pigment
  }

  // Concentrate samples on the front and around the lips and eyes.
  const heights=[-106,-104,-102,-99,-96,-91,-86,-81,-77,-73,-69,-66,-63,-60,
    -57,-54,-51,-48,-45,-42,-40,-38,-36,-34,-32,-30,-28,-26,-24,-21,-18,-15,
    -12,-9,-6,-3,0,3,6,9,12,16,20,25,32,41,53,66,79,91,102,114,124,132,138,143,145]
  patch(72,heights.length-1,(u,v,i,j)=>{
    const h=heights[j],a=(u-.5)*TAU-.69*sin((u-.5)*TAU)
    const [w,f,b]=skull(h,profile),x=w*sin(a)
    const z=cos(a)>0?face(x,h):.5*(f+b+(f-b)*cos(a))
    const c=complexion(x,h)
    if(cos(a)<0)c.multiplyScalar(.83)
    return [x,1590+h,z,c]
  },true)

  for(const s of [-1,1]){
    // Almond aperture. The iris and pupil follow the corneal bulge, with a
    // dark limbal rim. Lid edges meet it exactly at the two canthi.
    function eye(t,v){
      const x=s*(eyeX+15.2*t),arc=Math.pow(max(.0001,1-t*t),.78)
      const y=profile.tilt*t-.61+arc*(-3.57+v*(8.1-.94*t))
      const z=face(x,y)+.7+arc*(4.23-1.6*(v-.5)**2)
      return [x,y,z]
    }
    patch(28,10,(u,v)=>{
      const [x,h,z]=eye(2*u-1,v), d=Math.hypot(x-s*eyeX,h)
      const sclera=color(0xb59e8b).multiplyScalar(.89-.31*v)
      const tint=iris.clone().multiplyScalar(.86+.26*sin(38*Math.atan2(x-s*eyeX,h)))
      tint.lerp(color(0x231e18),ramp(d,4.35,5.48))
      tint.lerp(sclera,ramp(d,5.41,6.05))
      tint.lerp(color(0x140e0b),1-ramp(d,2.06,2.89))
      tint.lerp(color(0xe4ddca),.76*bell(x-s*eyeX+1.57,.79)*bell(h-1.65,.85))
      return [x,1590+h,z,tint,-(1-ramp(abs(2*u-1),.55,1))]
    },false,s<0)
    for(const upper of [0,1]){
      patch(20,4,(u,v)=>{
        const t=u*2-1,[x,y,z]=eye(t,upper),h=y+(upper?7:-6)*v
        const c=complexion(x,h)
        c.multiplyScalar(upper ? (v===0 ? .29 : .99-.15*bell(v-.75,.12)):1-.17*bell(v-.87,.16))
        // Close over the full aperture, anchoring the corners and brow.
        const drop=upper?(y-eye(t,0)[1])*(1-v)/9.2:0
        return [x,1590+h,blend(z+.13,face(x,h)-.65,v)+1.52*sin(v*PI),c,drop]
      },false,upper?s<0:s>0)
    }
    patch(26,4,(u,v)=>{
      const x=s*(eyeX-21+49*u)
      const taper=(.28+.72*ramp(u,0,.14))*(1-.94*u**3)
      const thickness=(tied||braided?4.7:6.1)*taper
      const arch=archHeight*sin(PI*u*(.83+.17*u))
      const y=10.8+arch-1.6*u+(v-.5)*thickness+.15*sin(51*u)+s*.52*sin(PI*u)
      const grain=.09*sin(69*u-3*v)+.06*cos(115*u-4*v)
      const c=hairTone.clone().lerp(complexion(x,y),1-taper*(.92-.32*(2*v-1)**2+grain))
      return [x,1590+y,face(x,y)+.34+.63*sin(v*PI)*taper,c]
    },false,s<0)
    // Nostrils sit on the sloping underside of the alar wings.
    patch(12,2,(u,v)=>{
      const a=u*TAU,r=.07+.93*v,x=s*(wing-.95+r*3.36*sin(a)),h=-36.35+r*1.48*cos(a)+.17*(abs(x)-wing)
      return [x,1590+h,face(x,h)+.62,color(0x391e18).lerp(pink,.52*v)]
    },true,s<0)

    // Ear helix rolls back into the shadowed concha, then the antihelix
    // rises towards the upper rim. The lobule is slightly inset.
    patch(18,7,(u,v,i,j)=>{
      const a=u*TAU,r=[.04,.28,.49,.62,.75,.88,1,.89][j]
      const x=s*(76+r*11.8*sin(a)+7*r*cos(a)+[1,3,5,4,7,9,8,2][j])
      const y=1571+r*31.5*cos(a),z=-4+r*14.5*sin(a)-6.5*r*cos(a)
      const c=pink.clone().multiplyScalar([.38,.49,1,.68,.94,1.08,.88,.64][j])
      return [x,y,z,c]
    },true,s>0)
  }

  for(const upper of [false,true]){
    patch(26,4,(u,v)=>{
      const x=(u-.5)*profile.mouth,t=2*u-1,a=max(.016,1-t*t)
      const split=-60+1.72*t*t+.42*t-.49*bell(x,4.1)
      const h=split+v*a*fullness*(upper?4.72+1.46*bell(abs(x)-5,3):-6.6)
      const c=lip.clone().multiplyScalar(v===0 ? .38 : upper ? .82 : 1.04).lerp(skinTone,v**4)
      return [x,1590+h,face(x,h)+a*(1.55+1.72*fullness*sin(v*PI)-1.87*v),c]
    },false,!upper)
  }

  // A swept hair cap follows the skull from a receding temple to the nape.
  const lift=helmet?2.3:[6,10,8,11,7,5][style]
  const temple=grey?43:tied||braided?17:28
  const frontLine=[53,60,67,51,55,77][style]
  patch(54,12,(u,v)=>{
    const a=TAU*u,t=cos(a)
    const line=blend(-63,frontLine,ramp(t,-.69,.75))-temple*bell(t-.49,.17)
      +5*sin(3*a)+3*sin(7*a)+1.1*cos(28*a)
    const h=blend(line,144.98,1-(1-v)**1.39)
    const [width,front,back]=skull(h,profile)
    // Sweep the locks towards the tied hair, or away from a side part.
    const sweep=tied?9*sin(a):style===1?-9:8
    const lock=.59*sin(29*a+sweep*v)+.26*cos(17*a+2*v)
    const pad=(3.7+lift*(.84+lock*.52))*(.27+.73*ramp(v,0,.24))*(1-v**4)
    const x=(width+pad)*sin(a)+lift*(style>=3?-.8:1.1)*v*v
    const z=(front+back)*.5+((front-back)*.5+pad)*cos(a)
    const c=hairTone.clone().multiplyScalar(.68+.74*v+.46*lock)
    if(grey)c.lerp(color(0xa6a39b),(.16+.27*bell(t-.08,.4))*(.68+.32*cos(23*a+7*v)))
    return [x,1590+h+v*v*lift,z,c]
  },true)
  if(tied&&!helmet){
    // Twisted knot anchored to the occiput. Taper before the poles so
    // adjacent triangles remain nondegenerate under neck rotation.
    patch(32,18,(u,v)=>{
      const a=TAU*u,b=PI*(v-.5)*.995,coil=7*a+4*b
      const r=cos(b)*(1+.046*cos(coil))
      const c=hairTone.clone().multiplyScalar(.86+.27*cos(coil)+.17*sin(15*a+9*b))
      return [45*r*sin(a),1665+42*sin(b),-113+45*r*cos(a),c]
    },true)
  }
  if(braided&&!helmet){
    // A three-strand plait sits just above the hairline, descending behind
    // the ears. Bend its centreline with the skull to avoid floating ends.
    patch(84,8,(u,v)=>{
      const a=u*TAU,b=v*TAU,h=54+34*cos(a)
      const [width,front,back]=skull(h,profile)
      const twist=3*b+14*a,rope=9+1.6*cos(twist)
      const pad=7+rope*cos(b)
      const c=hairTone.clone().multiplyScalar(1+.36*cos(twist)+.12*sin(23*a-b))
      return [(width+pad)*sin(a),1590+h+rope*sin(b),(front+back)*.5+((front-back)*.5+pad)*cos(a),c]
    },true)
  }
  if(beard){
    for(const s of [-1,1])patch(16,3,(u,v)=>{
      const x=s*(.4+28*u),h=-54-13*u*u+v*(7.4+3.1*u)-.8*sin(41*u)*(1-v)
      const c=hairTone.clone().multiplyScalar(1+.32*sin(53*u)).lerp(skinTone,.32*v+.29*u**4)
      return [x,1590+h,face(x,h)+1.4+sin(v*PI),c]
    },false,s<0)
    patch(40,8,(u,v)=>{
      const a=(u-.5)*2.89
      const t=abs(sin(a))
      const top=-69+30*t**2.15+1.6*cos(a*14)
      const bottom=-103-(style===0?8:3)+30*t*t
      const h=blend(bottom,top,v)
      const clamped=max(-98,h)
      const [w]=skull(clamped,profile)
      const x=sin(a)*w
      const z=face(x,clamped)+1.55+(1-v)*(4+1.39*sin(51*a))-7*(1-v)**3
      const shade=hairTone.clone().multiplyScalar(.73+.59*v+.38*sin(33*a+v))
      if(grey)shade.lerp(color(0x9a9285),(.24+.14*cos(29*a+3*v))*(1-v))
      return [x,1590+h,z,shade.lerp(complexion(x,h),.71*v**5)]
    })
  }
  return finish()
}

// Millimetres in the forearm frame. The oval haft narrows towards the blade.
export function haftRadii(z){
  const u=(z+105)/195
  return [blend(23,17,u),blend(20,16,u)]
}

// Hand length runs down the forearm's local -Y axis. The thumb is on the
// forward (+Z) side. Mirroring X swaps left and right including winding.
export function hand(skin,side,grip=false){
  const {patch,finish}=surface()
  const tone=color(skin),nail=tone.clone().lerp(color(0xe4b39b),.61)
  const mirror=side<0?-1:1
  const tool=grip==='tool'
  const palm=tool?
    [[-355,24,7,30],[-347,29,12,39],[-334,33.4,14,45],[-308,33,17,46],[-288,20,21,44],[-271,6,26,38],[-252,0,29,35]]:
    grip?
    [[-356,30,9,20],[-347,29,14,39],[-334,28,16,45],[-308,23,19,46],[-288,13,22,44],[-271,5,26,38],[-252,0,29,35]]:
    [[-354,0,10,30],[-346,0,14,41],[-328,0,17,45],[-308,0,19,44],[-285,0,22,43],[-268,0,25,38],[-252,0,29,35]]
  patch(20,palm.length-1,(u,v,i,j)=>{
    const [y,center,rx,rz]=palm[j],a=TAU*u
    const z=rz*cos(a)
    const tendons=sin(a)>0 ? 1.8*bell(y+328,35)*cos(.312*z+PI) : 0
    const crease=sin(a)<0 ? .14*bell(y+310-.34*z,4) : 0
    const light=.94+.085*sin(a)-.11*bell(y+269,4)-crease
    return [mirror*(center+rx*sin(a)+tendons),y,z,tone.clone().multiplyScalar(light)]
  },true,mirror<0,{row:0,point:[mirror*palm[0][1],palm[0][0]-2,0,tone]})

  function finger(joints,isThumb){
    // A tangent frame follows each knuckle. The nail occupies the distal
    // dorsal surface. Each profile is inset slightly at the flexion creases.
    const n=joints.length-1
    const [tx,ty,tz]=joints[n]
    patch(10,n,(u,v,i,j)=>{
      const [x,y,z,r]=joints[j],a=TAU*u
      const before=joints[max(0,j-1)],after=joints[min(n,j+1)]
      const dx=after[0]-before[0],dy=after[1]-before[1],dz=after[2]-before[2]
      const flat=Math.hypot(dx,dy),length=Math.hypot(flat,dz)
      // Bend the cross section with the thumb towards the other fingers.
      // Its nail faces away from the fingertips in opposition.
      const outside=sin(a),dorsal=isThumb?-outside:outside
      const nailArea=j>=n-3&&j<n&&dorsal>.56
      const crease=j===3||j===6
      const f=r*(isThumb?.89:.96)*outside/flat
      const lateral=r*cos(a)/length,tilt=lateral*dz/flat
      const c=(nailArea?nail:tone).clone()
      c.multiplyScalar(.94+.08*dorsal-(crease?.095:0))
      return [mirror*(x-f*dy-tilt*dx),y+f*dx-tilt*dy,z+lateral*flat,c]
    },true,mirror>0,{row:n,point:[mirror*tx,ty,tz,tone]})
  }
  for(let i=0;i<4;i++){
    const z=31-20.6*i, r=[10.2,10.48,9.93,8.53][i]
    const len=[73,82,76,61][i],splay=[5,2,-2,-6][i]
    const y=[-341,-345,-343,-337][i]
    if(tool){
      // Four different flexion arcs. The palm side follows the tapered haft,
      // with slight compression of the pads at contact.
      const [rx,ry]=haftRadii(z)
      const sweep=[3.04,3.24,3.12,2.88][i]
      const sizes=[1,1.04,.98,1.02,.92,.93,.95,.85,.85,.78,.56,.18]
      finger([-.09,.06,.17,.29,.4,.52,.62,.73,.83,.91,.97,1].map((t,j)=>{
        const a=t*sweep,radius=r*sizes[j]
        const pad=.96*max(radius,r*.76)-.28
        return [(rx+pad)*cos(a),-329-(ry+pad)*sin(a),z,radius]
      }),false)
    }else if(grip){
      const h=i===3?4:0
      finger([[28,-327,z,r],[30,-341+h,z,1.1*r],[27,-348+h,z,r],
        [21,-355+h,z,.96*r],[11,-359+h,z,r],[-1,-360+h,z,.94*r],
        [-13,-357+h,z,.87*r],[-22,-349+h,z,.88*r],[-25,-341+h,z,.81*r],
        [-24,-334+h,z,.77*r],[-19,-328+h,z,.48*r],[-17,-326+h,z,.18*r]],false)
    }else{
      const curl=12+i*4
      const ts=[0,.12,.32,.44,.49,.59,.73,.77,.84,.93,.975,1]
      const sizes=[1,1.07,.95,1.01,.92,.89,.92,.82,.83,.76,.53,.12]
      finger(ts.map((t,j)=>[3-curl*t*t,y-t*len,z+t*splay,r*sizes[j]]),false)
    }
  }
  finger(tool?[
    [17,-285,22,16],[9,-292,29,16],[-3,-299,35,15],[-14,-303,38,13],
    [-25,-310,37,12],[-34,-319,34,11],[-40,-327,30,11],[-42,-334,26,10],
    [-42,-340,20,9],[-41,-343,15,6],[-40,-344,12,2]
  ]:grip?[
    [12,-284,24,16],[7,-289,31,16],[-6,-296,35,15],[-14,-304,36,13],
    [-21,-313,36,12],[-24,-322,35,11],[-25,-329,33,11],[-25,-336,31,10],
    [-23,-343,28,9],[-21,-347,26,6],[-20,-349,25,2]
  ]:[
    [-4,-277,24,15],[-9,-286,33,16],[-14,-296,42,15],[-18,-305,48,13],
    [-21,-315,51,12],[-26,-326,54,11],[-30,-333,55,11],[-33,-340,55,10],
    [-35,-346,54,9],[-35,-351,53,6],[-35,-353,53,2]
  ],true)
  return finish()
}
