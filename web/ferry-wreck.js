import * as T from 'three'

const oak=0x875332,pitch=0x35261d,split=0xba8450,copper=0xc27843,bronze=0xad8641
const iron=0x293034,slate=0x566367,rust=0x975236,olive=0x626c57,ash=0xb3b6a2
const {PI,sin,cos}=Math

// Ferry local coordinates match the intact model. Widths are half-beams.
const sizes=[[1.90,.47,.22],[2.06,.52,.25],[2.20,.62,.40],[2.34,.58,.39],[2.44,.64,.39]]

function strip(w,n,tint,point){
  const g=new T.PlaneGeometry(1,1,n,1),p=g.attributes.position
  for(let i=0;i<p.count;i++)p.setXYZ(i,...point(p.getX(i)+.5,p.getY(i)+.5))
  g.computeVertexNormals()
  w.add(g,tint)
}

function hull(w,{level,half,beam,deck,metal,width}){
  // The fracture crosses the hold obliquely. Short deck planks and
  // peeled strakes expose the frames of the flooded compartment.
  const plates=metal?[iron,rust,iron,slate,level===5?olive:slate]:[pitch,oak,0x684338,oak,pitch]
  const rise=t=>deck+.095*t**6
  const gap=(s,x,i)=>.06+.1*x+s*(.13+.048*sin(i*3.4+x))
  for(const s of [-1,1]){
    for(const side of [-1,1]){
      for(const [i,tint] of plates.entries()){
        strip(w,14,tint,(a,b)=>{
          const u=(i+b)/plates.length
          const t=s*a+(1-a)*gap(s,side,i)
          return [side*width(t)*(.52+.48*sin(u*1.9)),u*(rise(t)+.3)-.3,t*half]
        })
      }
      for(let j=0;j<3;j++){
        const t=gap(s,side,1)+s*j*.115,x=side*width(t),z=t*half
        w.beam([.62*x,-.23,z],[x*1.16,deck+.11+.07*cos(9*t),z+s*.12],.031,metal?rust:split)
      }
    }
    for(let i=0;i<10;i++){
      strip(w,14,i%2?(metal?slate:oak):(metal?0x4c575c:0x9e7246),(a,b)=>{
        const x=(i+b)/5-1,t=s*a+(1-a)*gap(s,x,i)
        return [x*width(t),rise(t),t*half]
      })
    }
    if(metal)w.box(2*width(s),deck+.29,.035,0,.055,s*half,0,0,slate)
    else w.beam([0,-.19,s*half*.91],[0,rise(s)+.05,s*half],.05,pitch)
  }
  for(let j=-2;j<=2;j++)w.beam([j*beam*.36,.05,-.51],[j*beam*.41,.03+.035*j,.51+.09*j],.027,metal?iron:split)
}

// A broken yard carries irregular strips of sagging cloth on one side.
function yard(w,y,z,span){
  w.beam([-.15,y+.15,z-.06],[span,y-.43,z+.19],.029,oak)
  for(const i of [0,1,3,4,5,7]){
    strip(w,4,i%2?0xa38d6a:0xebd2a4,(a,b)=>{
      const u=(i+a)/8
      return [-.15+u*(span+.15),y+.15-u*.58-(1-b)*(.22+.11*sin(i*3.7)+.035*a),
        z-.06+.25*u+.045*sin(a*PI)+.12*(1-b)]
    })
  }
}

function rowingBoat(w,{level,half,deck,width}){
  const cap=level===1?copper:bronze
  for(const i of [-5,-4,-3,-2,3,4]){
    const t=i*.145,z=t*half,x=width(t)
    w.box(1.95*x,.046,.09,0,deck+.045,z,.04*sin(i),.025*i,split)
    const s=i%2?-1:1,tip=[s*(1.02+.14*cos(i)),.035,z-.23]
    w.beam([s*.18,deck+.08,z],tip,.021,oak)
    w.add(new T.SphereGeometry(1,8,4).scale(.18,.018,.055).rotateY(.34*s).translate(...tip),split)
    w.beam([-x,deck+.015,z],[x,deck+.015,z],.022,cap)
  }
  w.beam([0,deck,-.5],[-.34,.91,-.76],.049,pitch)
  w.beam([0,deck,half*.89],[0,.6,half+.095],.054,cap)
  if(level===1){
    // Crumpled awning above the steering bench.
    w.beam([.22,deck,-1.56],[.28,.71,-1.47],.021,oak)
    strip(w,8,0xc79965,(a,b)=>[-.34+a*.69,.28+.44*a+.06*sin(b*PI)-.12*sin(a*PI),-1.54+b*.82])
  }else{
    yard(w,.91,-.76,1.08)
    w.beam([0,deck,1.14],[-.83,.07,.27],.055,oak)
    for(let i=0;i<3;i++)w.box(.68-i*.06,.074,.2,0,deck+.13+i*.04,-1.18-i*.19,.05,.1,bronze)
  }
}

function sailShip(w,{deck}){
  for(let i=0;i<4;i++){
    const x=.53-i*.042,z=-1.24-i*.2
    w.box(2*x,.36,.21,0,deck+.18,z,0,0,oak)
    w.box(2*x+.07,.056,.21,0,deck+.38,z,.02*i,-.044*i,split)
    for(const s of [-1,1])w.box(.04,.137,.134,s*x,deck+.22,z,0,0,pitch)
  }
  w.beam([0,deck,-.71],[.22,1.31,-.85],.06,pitch)
  yard(w,1.26,-.85,1.29)
  w.beam([-.4,deck+.37,-1.44],[.22,1.31,-.85],.014,split)
  w.beam([0,deck,1.2],[-1.28,.09,.19],.052,oak)
  w.beam([0,deck,1.57],[.11,.65,2.54],.035,split)
  for(let j=0;j<3;j++)w.add(new T.CylinderGeometry(.1,.11,.21,10).rotateZ(j*.3).translate(-.28+j*.2,deck+.105,1.31),oak)
}

function powered(w,{level,deck,half,width}){
  const modern=level===5,z=modern?-.56:-1.18,tint=modern?olive:slate
  w.box(.82,.31,.64,0,deck+.14,z,0,.08,tint)
  w.box(.9,.06,.71,-.02,deck+.31,z,0,.08,iron)
  w.box(.68,.21,.53,-.05,deck+.42,z,0,.08,tint)
  w.box(.75,.05,.56,-.06,deck+.55,z,0,.08,ash)
  for(let j=-2;j<=2;j++)w.box(.091,.09,.035,-.05+.123*j,deck+.44+.01*j,z+.262,0,.08,iron)
  for(const s of [-1,1])for(const i of [-7,-6,-5,-4,4,5,6,7]){
    const t=i*.114,x=s*width(t)
    w.add(new T.CircleGeometry(.033,9).rotateY(s*PI/2).translate(x,deck-.068,t*half),iron)
    w.beam([x,deck,t*half],[x*1.12,deck+.14+.04*sin(i),t*half+.042],.014,ash)
  }
  if(modern){
    // Bow ramp hanging by one hinge, bent radar mast and aerial.
    w.add(new T.BoxGeometry(.83,.065,.69).rotateX(.63).rotateZ(-.26).translate(0,.27,half+.18),olive)
    for(const x of [-.34,.34])w.beam([x,deck,half-.1],[x,.078-x*.27,half+.47],.032,iron)
    w.beam([-.07,deck+.53,z],[.64,1.18,z-.24],.032,iron)
    w.box(.54,.066,.085,.62,1.18,z-.24,.11,-.72,ash)
    w.beam([-.28,deck+.53,z],[-.35,1.25,z+.15],.012,iron)
  }else{
    w.beam([.01,deck,-1.79],[.34,1.19,-1.91],.156,rust)
    w.beam([.34,1.19,-1.91],[.39,1.31,-1.93],.16,iron)
    w.beam([0,deck,1.42],[-.29,.89,1.3],.043,slate)
    w.beam([-.29,.89,1.3],[-.93,.085,.19],.038,iron)
    w.beam([0,deck,1.42],[-.93,.085,.19],.012,ash)
    for(const t of [.94,1.76])w.box(.67,.091,.41,0,deck+.04,t,.09,-.04,iron)
  }
}

export function ferryWreck(w,level){
  const [half,beam,deck]=sizes[level-1],metal=level>=4
  const width=t=>beam*(level===5?1-.26*t**6:metal?.36+.64*Math.sqrt(1-t*t):Math.pow(1-t*t,.54))
  const shape={level,half,beam,deck,metal,width}
  hull(w,shape)
  if(metal)powered(w,shape)
  else if(level===3)sailShip(w,shape)
  else rowingBoat(w,shape)
}
