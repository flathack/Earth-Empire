import * as T from 'three'

const pitch=0x302722,oak=0x815338,ash=0xc4925b,brass=0xb48449
const iron=0x2a3033,rust=0x824734,slate=0x596568,steel=0x95a3a4
const {sin,cos,PI}=Math

// UVs and vertex normals are kept for the shared wreck material.
function skin(w,n,point,tint){
  const g=new T.PlaneGeometry(1,1,n,1),p=g.attributes.position
  for(let i=0;i<p.count;i++)p.setXYZ(i,...point(p.getX(i)+.5,p.getY(i)+.5))
  g.computeVertexNormals()
  w.add(g,tint)
}

// Leave a flooded break across the waist. The ends of adjacent strakes
// and deck boards tear at different lengths, exposing the frames below.
function brokenHull(w,{half,deck,width,steam,galley}){
  const planks=steam?[rust,iron,slate,0x69787b,iron]:[pitch,oak,0x68432e,ash,pitch]
  const rise=t=>deck+t**6*(t<0&&galley ? .3:.12)
  const tear=(end,i)=>end*(.14+.09*sin(i*7.7+end))
  for(const end of [-1,1]){
    for(const side of [-1,1]){
      for(const [i,tint] of planks.entries()){
        skin(w,14,(a,b)=>{
          const u=(i+b)/planks.length
          const v=side===end?1-a:a
          const t=end*v+(1-v)*(tear(end,i)+end*.035*b)
          return [side*width(t)*(.48+.52*sin(u*1.65)),u*(rise(t)+.31)-.31,t*half]
        },tint)
      }
      for(let j=0;j<3;j++){
        const t=end*(.17+.09*j),x=width(t)*side
        w.beam([.62*x,-.23,t*half],[x*1.1,deck+.098+.072*cos(j*4+side),t*half+.14*end],.028,steam?rust:pitch)
      }
    }
    for(let i=0;i<10;i++){
      skin(w,14,(a,b)=>{
        const v=end>0?a:1-a,t=end*v+(1-v)*(tear(end,i+2)+.052*b)
        return [width(t)*((i+b)/5-1),rise(t),half*t]
      },steam?(i%2?slate:0x69777a):(i%2?oak:0xa4774c))
    }
    w.beam([0,-.17,end*half*.91],[0,rise(end),end*half],.04,steam?iron:pitch)
  }
  for(let i=-2;i<=2;i++)
    w.beam([i*.16,.01,-.53],[i*.16+.055*i,.09*cos(i),.32+.13*sin(i)],.038,steam?rust:pitch)
}

function galley(w,{level,half,width,deck}){
  const count=4+level*2
  for(const s of [-1,1]){
    for(let i=0;i<count;i++){
      const t=1.3*(i/(count-1)-.5)
      if(Math.abs(t)<.22)continue
      const x=s*width(t),z=t*half
      if(i%3!==1){
        const blade=[s*(1.12+.14*cos(i)),.035+.06*sin(i),z-.24]
        w.beam([x*.78,deck,z],blade,.018,ash)
        w.add(new T.SphereGeometry(1,7,4).scale(.135,.016,.051).rotateZ(-s*.36).translate(...blade),oak)
      }else w.beam([x*.78,deck,z],[x*1.44,.19,z+.08],.022,oak)
      if((level===4||i%2===0)&&i%3!==0)
        w.add(new T.CylinderGeometry(.098,.098,.03,12).rotateZ(s*1.34).translate(x,deck+.034,z),brass)
    }
  }
  w.beam([0,.09,half*.79],[0,.06,half+.27],.067,brass)
  w.beam([0,.45,-half+.11],[.17,.92,-half-.09],.052,oak)
  w.beam([0,deck,-.6],[.26,.9,-.35],.041,pitch)
  w.beam([.26,.9,-.35],[.44,.85,-.31],.016,ash)
  if(level>=3){
    w.beam([0,deck,.89],[-1.11,.07,.29],.034,oak)
    w.box(.72,.058,.63,-.07,deck+.13,-1.34,.21,.23,ash)
  }
  if(level===4){
    w.box(.63,.09,.69,.15,deck+.27,-1.17,-.16,-.31,oak)
    for(let i=-2;i<=1;i++)w.box(.104,.16,.064,.08+i*.131,deck+.4-i*.037,-.87,.05,-.3,ash)
  }
}

function sailFrigate(w,{level,half,width,deck}){
  const cabin=[.42,.3,.2][level-5]
  for(let i=0;i<4;i++){
    const z=-1.24-i*.177,x=width(z/half)*.91
    w.box(2*x,cabin,.18,0,deck+cabin*.5,z,0,0,i%2?oak:pitch)
    w.box(2*x,.03,.18,0,deck+cabin,z,.025*i,.03*i,ash)
    for(const s of [-1,1])w.box(.042,.11,.095,s*x,deck+cabin*.52,z,0,0,iron)
  }
  for(const s of [-1,1]){
    for(let i=0;i<=level;i++){
      const t=i/level-.48,x=s*width(t),z=t*half
      if(Math.abs(t)<.25)continue
      w.box(.045,.117,.123,x,deck-.13,z,0,0,pitch)
      w.beam([x,deck-.13,z],[x+s*.127,deck-.145,z],.036,iron)
    }
  }
  // Broken foremast with a yard hanging from one shroud and torn canvas.
  const top=1.12+(level-5)*.11
  w.beam([0,deck,.93],[.37,top,.64],.045,pitch)
  w.beam([-.34,top+.13,.57],[1.13,top-.49,.69],.029,oak)
  w.beam([-.34,top+.13,.57],[-.44,deck,1.22],.011,ash)
  for(let j=0;j<8;j++){
    if(j===4||j===6)continue
    skin(w,3,(a,b)=>{
      const u=(j+a)/8
      return [-.32+u*1.42,top+.11-u*.6-(1-b)*(.22+.147*cos(j*4)+.04*a),
        .59+.12*u+.057*sin(a*PI)+.17*(1-b)]
    },j%2?0xb7a47f:0xd9c699)
  }
  w.beam([0,deck,1.36],[-.18,.63,half+.34],.035,ash)
  w.beam([0,deck,-.6],[-1.3,.105,-.2],.047,oak)
  w.beam([-.84,.24,-1.15],[-1.14,.2,.39],.029,ash)
  w.beam([0,deck+cabin,-1.38],[-.19,1.21,-1.56],.044,pitch)
}

function destroyer(w,{level,deck,width,half}){
  const stacks=level===8?4:level===9?2:1,r=[.106,.135,.19][level-8]
  for(let i=0;i<stacks;i++){
    const z=.23-(i+.55)*1.21/stacks,dx=i%2 ? .2:-.31,h=i===0 ? .37:.64
    w.beam([0,i===0 ? .03:deck,z],[dx,deck+h,z-.17],r,slate)
    w.beam([dx,deck+h,z-.17],[dx*1.14,deck+h+.09,z-.2],r,iron)
  }
  for(const s of [-1,1]){
    for(let j=-6;j<=6;j++){
      if(Math.abs(j)<3)continue
      const t=j*.118,x=s*width(t)
      w.add(new T.CircleGeometry(.032,8).rotateY(s*PI/2).translate(x*1.01,deck-.074,t*half),iron)
      w.beam([x,deck,t*half],[x*1.11,deck+.085,t*half+.043],.012,steel)
    }
  }
  // Shifted bridge, collapsed antenna and intact after gun mount.
  w.box(.66,.27,.68,.03,deck+.113,.69,0,-.095,slate)
  w.box(.5,.19,.52,.085,deck+.316,.65,.1,-.19,steel)
  w.box(.61,.084,.4,.14,deck+.442,.6,.1,-.22,iron)
  w.box(.68,.043,.436,.158,deck+.502,.59,.1,-.22,steel)
  w.beam([.16,deck+.5,.59],[.83,.64,-.18],.024,iron)
  w.beam([.13,.77,-.06],[.81,.75,.49],.014,steel)
  if(level===10)w.add(new T.SphereGeometry(.124,10,6).translate(.83,.64,-.18),0xb3b4aa)
  for(const z of level===9?[-1.51,-1.02]:[-1.51]){
    w.add(new T.CylinderGeometry(.13,.21,.19,10).translate(0,deck+.096,z),slate)
    for(const x of level===8?[0]:[-.054,.054])
      w.beam([x,deck+.14,z],[x-.17,deck+.147,z-.42],.025,iron)
  }
  w.add(new T.CylinderGeometry(.13,.21,.19,10).rotateZ(.69).translate(-.28,deck+.065,1.38),iron)
}

export function frigateWreck(w,level){
  const galleyHull=level<=4,steam=level>=8
  const half=[1.78,1.88,2,2.02,2.13,2.21,2.23,2.36,2.47][level-2]
  const beam=galleyHull ? .48:steam ? .45:.63
  const deck=galleyHull ? .2:steam ? .25:.35
  const width=t=>beam*Math.pow(Math.max(.003,1-t*t),t<0&&!galleyHull ? .34:.78)
  const shape={level,half,deck,width,steam,galley:galleyHull}
  brokenHull(w,shape)
  const fittings=galleyHull?galley:steam?destroyer:sailFrigate
  fittings(w,shape)
}
