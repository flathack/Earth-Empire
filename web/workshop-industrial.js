import * as T from 'three'

// A rail-served machine shop. Each north-light bay is closed at both ends by
// the brick gable, with a steep glazed pitch over the travelling crane.
export function industrial({box,shaft,place,stage,far,equipment,ramp}){
  const red=0xad5740,brick=0x9a4933,buff=0xd0a47c,soot=0x38332f,stone=0x998e80
  const iron=0x3b4142,zinc=0x7d8885,pane=0x91afa9,oak=0xa57044
  const sides=[-1,1]
  const wall=(x,y,z,w,h,d,c)=>box(x,y,z,w,h,d,c,'clay')
  const metal=(x,y,z,w,h,d,c=iron,slope=0)=>box(x,y,z,w,h,d,c,'steel',slope)
  const stack=(y,h,r,t,c)=>place(new T.CylinderGeometry(t,r,h,far?8:16),-1.433,y,-.55,c,'clay')
  stage(0)
  wall(.09,.08,-.14,2.67,.38,2.08,0x685f54)
  wall(-1.425,.09,-.55,.62,.4,.66,stone)
  wall(.09,.315,-.14,2.69,.09,2.08,stone)
  ramp(.9,1.60,.36,stone)

  stage(1)
  // Corbelled furnace flue and iron tension bands.
  wall(-1.433,.67,-.55,.55,.76,.55,brick)
  wall(-1.433,1.04,-.55,.61,.12,.61,buff)
  stack(1.9,1.6,.264,.198,red)
  if(!far){
    for(let i=0;i<5;i++){
      const r=.267-.012*i
      stack(1.2+.302*i,.027,r,r,soot)
    }
    metal(-1.433,.68,-.258,.35,.47,.045)
    for(let i=0;i<4;i++)metal(-1.433,.56+.064*i,-.229,.26,.025,.02,zinc)
  }
  wall(.14,1.53,-1.06,2.42,2.34,.16,brick)
  wall(.14,2.39,.773,2.42,.62,.16,red)
  for(const s of sides){
    const x=.14+s*1.14,jamb=.14+s*.897
    wall(x,1.53,-.147,.14,2.34,1.986,brick)
    wall(jamb,1.22,.773,.624,1.72,.16,red)
    wall(jamb,.514,.885,.642,.31,.11,stone)
    wall(x,2.62,-.147,.22,.115,2.075,buff)
    for(const z of [-1.032,-.123,.797]){
      wall(x+s*.067,1.52,z,.132,2.32,.132,red)
      if(!far)wall(x+s*.067,.55,z,.18,.38,.195,stone)
    }
    for(const z of [-.59,.316]){
      const outer=x+s*.076
      box(outer,1.817,z,.023,1.05,.705,pane,'glass')
      wall(outer,1.26,z,.116,.085,.775,buff)
      if(!far){
        wall(outer,2.393,z,.103,.08,.77,red)
        for(let i=-1;i<=1;i++)metal(outer+s*.017,1.817,z+i*.174,.027,1.052,.024)
        for(const y of [1.57,1.85,2.13])metal(outer+s*.017,y,z,.027,.026,.72)
      }
    }
    // Sliding plank doors pulled clear of the track.
    box(jamb,1.374,.883,.594,1.418,.06,0x6a4e36)
    metal(jamb,2.086,.929,.69,.08,.08)
    box(jamb,1.416,.931,.354,.72,.034,0xffffff,'cloth')
    if(!far){
      for(const h of [.72,1.995])metal(jamb,h,.928,.603,.054,.04)
      for(const a of sides)metal(jamb+a*.238,1.36,.925,.039,1.28,.03)
      for(const h of [1.079,1.757])metal(jamb,h,.955,.354,.032,.016,buff)
      for(let j=0;j<14;j++){
        const w=j%2?.13:.179
        wall(.14+s*.543,.732+.095*j,.924,w,.087,.19,j%3===0?brick:red)
      }
    }
    equipment(()=>{
      const track=.09+s*.289
      metal(track,.366,-.024,.049,.048,1.85,zinc)
      shaft([track,.37,.9],[track,.021,1.6],.023,zinc,'steel',6)
    })
  }
  wall(.14,2.645,.874,2.49,.112,.171,buff)
  box(.14,2.371,.87,2.238,.336,.053,pane,'glass')
  metal(.14,2.168,.915,2.449,.102,.127)
  if(!far){
    for(let j=-5;j<=5;j++)metal(.14+j*.222,2.371,.908,.027,.345,.033)
    for(let j=-3;j<=3;j++)metal(.14+j*.303,2.366,.939,.405,.033,.031,iron,(j%2?1:-1)*.719)
    for(const s of sides){
      metal(.14+s*.562,1.899,.96,.234,.098,.175)
      box(.14+s*.562,1.835,.96,.188,.052,.131,0xffcb74,'glow')
    }
    // Stock on high rear racks leaves the track clear for the gun carriage.
    for(const x of [-.21,.49])metal(x,1.22,-.891,.065,1.72,.067)
    for(let i=0;i<3;i++)shaft([-.4,1.416+i*.178,-.8],[.66,1.416+i*.178,-.8],.081,zinc,'steel')
  }
  // Park the trolley against the back wall, behind the plane of the doors.
  equipment(()=>{
    metal(.09,.522,-.506,.685,.135,.85,0x5a6869)
    for(const z of [-.824,-.189]){
      metal(.09,.655,z,.566,.166,.11,0xa27b42)
      if(!far)for(const s of sides){
        shaft([.09+s*.245,.474,z],[.09+s*.333,.474,z],.094,iron,'steel',12)
        metal(.09+s*.164,.787,z,.078,.199,.11,iron,-s*.44)
      }
    }
    shaft([.09,.86,-.94],[.09,.86,-.06],.135,0x737571,'steel',far?7:16)
    if(!far){
      for(const z of [-.94,-.68,-.14])shaft([.09,.86,z],[.09,.86,z+.074],.155,iron,'steel',16)
      shaft([.09,.86,-.062],[.09,.86,-.055],.093,0x151716,'steel',16)
    }
  })
  if(!far){
    // Projecting I-beam with a suspended block and paired chains.
    for(const y of [1.954,2.095])metal(.14,y,.437,.161,.032,1.922)
    metal(.14,2.024,.437,.047,.142,1.922)
    metal(.14,1.881,1.018,.179,.116,.19,0xc7994e)
    for(const s of sides){
      shaft([.14+s*.056,1.844,1.018],[.14+s*.056,1.74,1.018],.013,zinc,'steel',6)
      shaft([.14,1.73,1.018],[.14+s*.09,1.63,1.018],.015,iron,'steel',6)
    }
    shaft([.045,1.73,1.018],[.235,1.73,1.018],.092,0xc7994e,'steel')
  }

  stage(2)
  stack(3.128,.856,.198,.155,red)
  stack(3.597,.086,.173,.198,buff)
  stack(3.701,.132,.197,.191,brick)
  stack(3.766,.04,.205,.205,soot)
  if(!far){
    stack(3.789,.009,.148,.148,0x1d1b19)
    for(const y of [2.83,3.21,3.52])stack(y,.034,.34-.04*y-.021,.34-.04*y-.021,soot)
  }
  for(const z of [-1.194,-.139]){
    const pitch=(start,finish,rise,tint,material)=>{
      const angle=Math.atan2(rise,finish-start),len=Math.hypot(finish-start,rise)
      const sheet=(x,w,thickness,color,kind)=>place(new T.BoxGeometry(w,thickness,len).rotateX(-angle),
        x,2.962,z+(start+finish)/2,color,kind)
      sheet(.14,2.504,.061,tint,material)
      if(!far)for(let i=-6;i<=6;i++)sheet(.14+.203*i,.026,.088,iron,'steel')
    }
    pitch(0,.813,.525,0x697977,'steel')
    pitch(.813,1.055,-.525,pane,'glass')
    metal(.14,3.238,z+.813,2.536,.062,.1,zinc)
    metal(.14,2.727,z+1.055,2.536,.075,.087)
    const shape=new T.Shape()
    shape.moveTo(0,0)
    shape.lineTo(.813,.525)
    shape.lineTo(1.055,0)
    shape.closePath()
    for(const s of sides){
      const g=new T.ExtrudeGeometry(shape,{depth:.087,bevelEnabled:false}).rotateY(-Math.PI/2)
      place(g,.183+s*1.16,2.694,z,brick,'clay')
    }
  }
}
