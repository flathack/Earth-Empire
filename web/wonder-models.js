import * as T from 'three'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'
import {arenaAspect} from './wonders.js'

const {sin,cos,PI}=Math
const marble=0xe7d9bb,stone=0xc4ad8c,base=0x9c866e,bronze=0xc5964d
const brick=0xb06a44,lapis=0x28567b,turquoise=0x3e827e,oak=0x663b25
const cloth=Symbol('team')
const cube=new T.BoxGeometry()
const templates=new Map(),dyes=new Map(),stages=new WeakMap()
const styles=[
  {marble:0xe7d9bb,stone:0xc4ad8c,base:0x9c866e,bronze:0xc5964d,brick:0xb06a44,lapis:0x28567b,lapisDark:0x254972,turquoise:0x3e827e,pool:0x457775,oak:0x663b25,brickB:0xb07d57,brickC:0xc38f66,woodLight:0xa8724b,roofLight:0xc57750,roofDark:0x9e5436,brickDark:0x9f4f34,sand:0xd7b588,flame:0xffbb5b},
  {marble:0xd6d0c0,stone:0xa8a291,base:0x7c766b,bronze:0x897755,brick:0x596268,lapis:0x364155,lapisDark:0x2b3445,turquoise:0x4c5f63,pool:0x4b6464,oak:0x4c3629,brickB:0xa19a89,brickC:0xb6af9c,woodLight:0x7d614a,roofLight:0x6b7578,roofDark:0x50595d,brickDark:0x4e565a,sand:0xbfb7a3,flame:0xffa64d},
  {marble:0xccc4b1,stone:0xafa08c,base:0x827364,bronze:0x566165,brick:0xa85d46,lapis:0x3c5660,lapisDark:0x2d424b,turquoise:0x5a7b78,pool:0x55706f,oak:0x523b2d,brickB:0xb0654d,brickC:0xbf785e,woodLight:0x876049,roofLight:0xb56b50,roofDark:0x5b6467,brickDark:0x4d575a,sand:0xb9ae97,flame:0xffcb66},
  {marble:0xd8ddda,stone:0x9da7a7,base:0x737e81,bronze:0x8d9a9f,brick:0x7d8c91,lapis:0x2e6f8f,lapisDark:0x235a75,turquoise:0x5ba1b1,pool:0x4f9db0,oak:0x60696b,brickB:0xb9c2c1,brickC:0xcbd2d0,woodLight:0x879496,roofLight:0x8fa2a8,roofDark:0x52646b,brickDark:0x52636b,sand:0xb6bfbb,flame:0xbfe8ff},
]
function recolor(color,style){
  const p=styles[style]
  switch(color){
    case 0xe7d9bb: return p.marble
    case 0xc4ad8c: return p.stone
    case 0x9c866e: return p.base
    case 0xc5964d: return p.bronze
    case 0xb06a44: return p.brick
    case 0x28567b: return p.lapis
    case 0x254972: return p.lapisDark
    case 0x3e827e: return p.turquoise
    case 0x457775: return p.pool
    case 0x663b25: return p.oak
    case 0xb07d57: return p.brickB
    case 0xc38f66: return p.brickC
    case 0xa8724b: return p.woodLight
    case 0xc57750: return p.roofLight
    case 0x9e5436: return p.roofDark
    case 0x9f4f34: return p.brickDark
    case 0xd7b588: return p.sand
    case 0xffbb5b: return p.flame
    default: return color
  }
}

// Place each architectural element directly in one indexed batch per finish.
// UV distances are in world metres. Repeat the same masonry across all teams.
function build(kind,style=0,continental=false){
  const root=new T.Group(),batches=new Map()
  const transform=new T.Matrix4(),normalTransform=new T.Matrix3()
  const p=new T.Vector3(),n=new T.Vector3(),tint=new T.Color()
  function place(shape,c,x,y,z,w=1,h=1,d=1,yaw=0,roll=0,finishName='clay'){
    if(c===cloth)finishName='reed'
    if(!batches.has(finishName))batches.set(finishName,{position:[],normal:[],color:[],uv:[],index:[],parts:[]})
    const b=batches.get(finishName),offset=b.position.length/3
    transform.makeRotationFromEuler(new T.Euler(0,yaw,roll,'YXZ')).scale(p.set(w,h,d)).setPosition(x,y,z)
    normalTransform.getNormalMatrix(transform)
    tint.set(c===cloth?0xffffff:recolor(c,style)).multiplyScalar(.96+.075*sin(41*x+91*y+67*z))
    const {position,normal}=shape.attributes
    let top=-Infinity
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(transform)
      top=Math.max(top,p.y)
      n.fromBufferAttribute(normal,i).applyNormalMatrix(normalTransform)
      const shade=(.62+.38*T.MathUtils.smoothstep(p.y,0,.52))*(.91+.09*n.y)
      b.position.push(p.x,p.y,p.z)
      b.normal.push(n.x,n.y,n.z)
      b.color.push(tint.r*shade,tint.g*shade,tint.b*shade)
      b.uv.push(Math.abs(n.x)>.7?p.z:p.x,Math.abs(n.y)>.7?p.z:p.y)
    }
    const idx=shape.index,start=b.index.length
    for(let i=0;i<(idx?.count??position.count);i++)b.index.push(offset+(idx?idx.getX(i):i))
    b.parts.push({top,start,end:b.index.length})
  }
  function box(c,x,y,z,w,h,d,yaw=0,roll=0){
    place(cube,c,x,y+h/2,z,w,h,d,yaw,roll,c===oak?'wood':'clay')
  }
  function drum(c,x,y,z,bottom,top,h,sides=12){
    const g=new T.CylinderGeometry(top,bottom,h,sides)
    place(g,c,x,y+h/2,z,1,1,1,PI/sides)
  }
  function steps(w,d,count){
    for(let i=0;i<count;i++)box(i?stone:base,0,i*.13-.08,0,w-i*.23,.135,d-i*.23)
  }
  function banner(x,y,z,yaw=0){
    box(cloth,x,y,z,.32,.72,.027,yaw)
    for(const dy of [0,.715])box(bronze,x,y+dy,z,.39,.042,.048,yaw)
  }
  function column(x,y,z,height,r){
    box(stone,x,y,z,r*2.7,.1,r*2.7)
    drum(marble,x,y+.1,z,r,r*.79,height-.25,12)
    drum(bronze,x,y+height-.15,z,r*.84,r*1.14,.08)
    box(marble,x,y+height-.07,z,r*2.56,.07,r*2.56)
  }
  // Square-headed spandrel with a genuinely open semicircular vault.
  function vault(r,h,depth){
    const s=new T.Shape()
    s.moveTo(-r,h)
    s.lineTo(-r,0)
    s.absarc(0,0,r,PI,0,true)
    s.lineTo(r,h)
    return new T.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:5}).translate(0,0,-depth/2)
  }
  function pediment(w,h,d,c,y,z){
    const s=new T.Shape()
    s.moveTo(-w/2,0)
    s.lineTo(0,h)
    s.lineTo(w/2,0)
    place(new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:false}),c,0,y,z-d/2)
  }

  const bays=continental?32:12,levels=continental?3:2
  const pitch=2*PI/bays,arenaFloor=.13,storey=continental?2.92:2.76,parapet=arenaFloor+levels*storey
  const crown=continental?11.2:3.32
  // The beacon roof also anchors the era-specific cross, bands and antenna.
  const lantern=7.15,roof=lantern+2.18
  if(kind==='babel'){
    // A broad lower stair splits at the front landing. Both side flights
    // reach the rear gallery without passing through the sanctuary.
    const rise=.17,mid=6*rise,upper=15*rise
    const ochre=0xc38f66
    box(base,0,-.08,0,5.52,.23,5.52)
    box(brick,0,.15,-.31,5.32,mid-.24,4.76)
    box(stone,0,mid-.09,-.84,5.32,.09,3.7)
    box(stone,0,mid-.09,1.54,5.4,.09,1.06)
    box(brick,0,mid,-2.16,5.32,upper-mid-.09,1.04)
    box(stone,0,upper-.09,-2.16,5.4,.09,1.04)
    box(stone,0,upper-.09,-1.58,2.88,.09,.12)
    function flight(x,z,start,count,depth,width){
      for(let i=0;i<count;i++){
        const at=z-(i+.5)*depth,y=start+rise*(i+1)
        box(ochre,x,start,at,width,y-start-.06,depth)
        box(stone,x,y-.06,at,width+.025,.06,depth)
        for(const sign of [-1,1]){
          const edge=x+sign*(width/2-.055)
          box(lapis,edge,y,at,.11,.14,depth)
          if(i%2===0||i===count-1)box(bronze,edge,y+.14,at,.046,.75,.046)
        }
      }
      const run=count*depth
      for(const sign of [-1,1])
        box(bronze,x+sign*(width/2-.055),start+.93+count*rise/2,z-run/2,
          Math.hypot(run,count*rise),.055,.061,PI/2,Math.atan2(rise,depth))
    }
    flight(0,3.87,0,6,.30,1.48)
    for(const sign of [-1,1]){
      flight(sign*2.08,1.01,mid,9,2.65/9,1.2)
      for(let i=0;i<5;i++){
        const x=sign*(.94+.38*i)
        box(ochre,x,.15,2.09,.21,.76,.14)
      }
      // Guard the outside of each landing, leaving the central stair open.
      for(const [y,z] of [[mid,1.54],[upper,-2.16]]){
        box(ochre,sign*2.61,y,z,.16,.78,1.05)
        box(stone,sign*2.61,y+.78,z,.19,.09,1.05)
      }
      for(const [y,z,w,x] of [[mid,2,1.88,1.7],[upper,-2.59,2.65,1.325]]){
        box(ochre,sign*x,y,z,w,.73,.15)
        box(stone,sign*x,y+.73,z,w,.1,.18)
        for(let i=0;i<5;i++)box(lapis,sign*(x+(i-2)*w/5),y+.28,z+Math.sign(z)*.08,.16,.16,.05,0,PI/4)
      }
    }
    // Deep jambs and two full-height timber doors on opposite levels.
    box(0xb07d57,0,mid,-.32,2.82,upper-mid,2.52)
    box(lapis,0,upper,-.32,2.51,2.46,2.37)
    box(ochre,0,upper,.903,1.66,1.03,.095)
    for(const side of [-1,1]){
      const floor=side>0?mid:upper,face=side>0?.96:-1.52
      for(let i=0;i<10;i++){
        const x=(i-4.5)*.117
        box(oak,x,floor,face,.114,2.17,.085)
        for(const y of [.23,1.88])box(bronze,x,floor+y,face+side*.05,.118,.053,.025)
      }
      for(const sign of [-1,1]){
        box(stone,sign*.71,floor,face,.24,2.18,.19)
        box(bronze,sign*.11,floor+1,face+side*.06,.048,.22,.07)
        box(ochre,sign*1.065,floor,face,.26,2.36,.18)
        banner(sign*1.06,floor+1.04,face+side*.115)
      }
      box(stone,0,floor+2.17,face,1.74,.19,.21)
      box(bronze,0,floor+2.36,face,2.39,.075,.19)
      for(let j=0;j<5;j++){
        const z=-1.24+j*.46
        box(ochre,side*1.31,upper,z,.15,2.36,.16)
      }
    }
    for(let i=0;i<7;i++){
      const x=(i-3)*.33
      box(bronze,x,3.83,.89,.16,.16,.06,0,PI/4)
      box(turquoise,x,4.3,.89,.21,.45,.065)
    }
    box(stone,0,5.01,-.32,2.8,.14,2.65)
    box(lapis,0,5.15,-.32,2.65,.18,2.5)
    box(bronze,0,5.33,-.32,2.78,.09,2.65)
    // Receding brick courses keep the ziggurat silhouette above the doors.
    for(let i=0;i<4;i++){
      const w=2.28-i*.42,y=5.42+i*.38
      box(brick,0,y,-.32,w,.32,w)
      for(let j=i-4;j<=4-i;j++){
        const u=.236*j
        for(const side of [-1,1]){
          box(ochre,u,y,-.32+side*w/2,.095,.29,.066)
          box(ochre,side*w/2,y,-.32+u,.066,.29,.095)
        }
      }
      box(i%2?lapis:turquoise,0,y+.29,-.32,w+.065,.04,w+.065)
      box(stone,0,y+.33,-.32,w+.1,.05,w+.1)
    }
    box(bronze,0,6.94,-.32,1.14,.11,1.14)
    for(const x of [-.47,.47])for(const z of [-.79,.15])drum(bronze,x,7.05,z,.075,.015,.31)
  }else if(kind==='ishtar'){
    // Two equal 12 cm rises and a full 32 cm tread on each side.
    box(base,0,-.08,0,6.6,.2,4.04)
    box(stone,0,.12,0,6.38,.12,3.4)
    const blue=0x254972
    place(vault(1,1.39,1.56),lapis,0,2.2,0)
    for(const side of [-1,1]){
      const x=1.99*side
      box(blue,x,.18,0,1.98,4.12,2.63)
      for(const [y,c] of [[.23,stone],[.46,turquoise],[1.37,bronze],[2.46,bronze],[3.57,turquoise],[4.12,bronze]])
        box(c,x,y,0,2.03,.095,2.69)
      for(let i=0;i<5;i++)for(const f of [-1,1]){
        box(lapis,x+(i-2)*.423,4.3,f*1.15,.28,.36,.33)
        box(bronze,x+(i-2)*.423,4.66,f*1.15,.31,.06,.36)
        if(f===1&&i>0&&i<4)box(lapis,x+side*.83,4.3,f*(i-2)*.575,.32,.36,.3)
      }
      for(const f of [-1,1]){
        for(let i=0;i<4;i++)for(const y of [.96,1.98,3.05]){
          box(bronze,x+(i-1.5)*.443,y-.105,f*1.332,.184,.184,.054,0,PI/4)
        }
        banner(x,1.58,f*1.397)
      }
      for(let i=0;i<8;i++)box(stone,side*1.04,.24+i*.245,0,.116,.232,2.75)
      for(let j=0;j<21;j++){
        const a=(j+.5)*PI/21
        box(j%2?stone:bronze,1.07*cos(a),2.2+1.07*sin(a)-.071,side*.8,.18,.142,.12,0,a)
      }
    }
    box(bronze,0,3.54,0,2.08,.12,1.67)
    for(let j=-2;j<=2;j++)for(const f of [-1,1]){
      box(blue,j*.4,3.66,.645*f,.26,.29,.29)
      box(bronze,j*.4,3.95,.645*f,.29,.052,.32)
    }
  }else if(kind==='zeus'){
    // Carry the entire colonnade on the landing. Only the two entrances
    // extend beyond the plinth, keeping the corners inside the 4 m radius.
    const rise=.44/3
    for(let i=0;i<3;i++){
      const y=i?i*rise:-.08
      box(i?stone:base,0,y,0,4.42-i*.23,(i+1)*rise-y,6.53-i*.3)
    }
    box(stone,0,.44,0,2.26,2.34,3.95)
    for(const f of [-1,1]){
      for(let i=0;i<2;i++){
        const depth=.17*(2-i),edge=(6.53-i*.3)/2
        box(marble,0,i*rise,f*(edge+depth/2),1.78,rise,depth)
      }
      for(const side of [-1,1]){
        for(let i=0;i<4;i++)box(oak,side*(.078+i*.15),.44,2*f,.145,2.16,.085)
        for(const y of [.68,1.51,2.27])box(bronze,side*.305,y,2.05*f,.56,.05,.024)
        box(bronze,side*.115,1.4,2.079*f,.058,.14,.044)
        box(marble,side*.65,.44,2*f,.09,2.16,.13)
      }
      box(bronze,0,2.6,2*f,1.44,.095,.15)
      for(const x of [-.91,.91])banner(x,1.37,2.04*f)
      for(let i=-4;i<=4;i++)column(1.55*f,.44,i*.666,2.34,.182)
      for(const x of [-.84,.84])column(x,.44,2.664*f,2.34,.165)
    }
    box(marble,0,2.78,0,3.64,.18,5.91)
    box(lapis,0,2.96,0,3.6,.18,5.86)
    for(let i=-8;i<=8;i++)for(const f of [-1,1])box(marble,1.82*f,2.96,i*.34,.068,.18,.109)
    box(marble,0,3.14,0,3.87,.12,6.1)
    pediment(3.84,.85,6.06,stone,3.26,0)
    for(const f of [-1,1]){
      pediment(3.06,.61,.03,lapis,3.3,3.04*f)
      box(bronze,0,3.395,3.07*f,.255,.255,.052,0,PI/4)
      box(brick,1*f,3.62,0,2.24,.15,6.24,0,-f*.416)
      for(let j=-14;j<=14;j++)box(0xc57750,f,3.74,j*.218,2.22,.048,.045,0,-f*.416)
    }
    box(0x9e5436,0,4.14,0,.12,.1,6.38)
  }else if(kind==='alexandria'){
    // Archive wings flanking an open reading court and an elevated rotunda.
    const floor=.31,eaves=floor+2.3
    box(base,0,-.08,0,5.72,.235,5.51)
    box(stone,0,.155,0,5.38,.155,4.87)
    for(const f of [-1,1]){
      // Two reflecting pools leave a dry central approach to the rotunda.
      const pool=.86*f,x=2.04*f
      box(0x457775,pool,floor,1.17,.44,.03,1.32)
      for(const side of [-1,1]){
        box(marble,pool+side*.25,floor,1.17,.06,.085,1.44)
        box(marble,pool,floor,1.17+side*.69,.44,.085,.06)
      }
      box(stone,x,floor,0,.94,eaves-floor,4.74)
      for(let j=-3;j<=3;j++){
        const z=j*.67
        box(oak,f*2.52,1.28,z,.045,.93,.29)
        box(bronze,f*2.56,1.2,z,.08,.08,.38)
        box(marble,f*2.54,2.21,z,.08,.075,.38)
      }
      for(const z of [.43,1.32,2.21])column(f*1.34,floor,z,eaves-floor,.117)
      column(f*.76,floor,2.21,eaves-floor,.122)
      box(marble,f*1.91,eaves,0,1.52,.15,4.86)
      box(0x9f4f34,f*1.91,eaves+.15,0,1.58,.18,4.94)
      for(let j=-12;j<=12;j++)box(brick,f*1.91,eaves+.33,j*.2,1.58,.036,.063)
      banner(x,1.37,2.43)
      // Recessed timber leaves in a square stone portal against the round wall.
      for(let j=0;j<4;j++)box(oak,f*(.068+j*.13),floor,.25,.125,2.16,.09)
      for(const y of [.58,1.99])box(bronze,f*.26,y,.306,.49,.055,.028)
      box(bronze,f*.092,1.33,.326,.065,.16,.054)
      box(marble,f*.585,floor,.135,.12,2.16,.37)
    }
    box(marble,0,eaves,2.21,2.3,.19,.52)
    box(brick,0,eaves+.19,2.21,2.24,.103,.58)
    box(stone,0,floor,.12,1.06,2.16,.18)
    box(marble,0,2.47,.15,1.38,.15,.41)
    box(bronze,0,2.62,.15,1.43,.055,.44)
    drum(stone,0,floor,-.99,1.22,1.22,2.89,16)
    for(let i=2;i<=14;i++){
      const a=i*PI/8
      column(1.35*sin(a),floor,1.35*cos(a)-.99,2.89,.104)
      box(oak,1.209*sin(a),1.52,1.209*cos(a)-.99,.23,.88,.05,a)
    }
    drum(marble,0,3.2,-.99,1.58,1.58,.2,16)
    drum(bronze,0,3.4,-.99,1.6,1.6,.08,16)
    for(let i=0;i<8;i++){
      const radius=k=>1.51*Math.sqrt(1-(k/8)**2)
      drum(turquoise,0,3.48+i*.135,-.99,radius(i),radius(i+1),.138,24)
    }
    drum(bronze,0,4.56,-.99,.108,.014,.28)
  }else if(kind==='pharos'){
    drum(base,0,-.08,0,3.78,3.6,.25,24)
    // The base is the first riser. Extend only the approach to the landing.
    for(let i=0;i<3;i++){
      const y=.17*(i+1),width=4.4-i*.38,length=3.06-.32*i-width/2
      box(stone,0,y,0,width,.17,width)
      box(marble,0,y,(width+length)/2,1.96,.17,length)
    }
    drum(marble,0,.68,0,2.24,1.6,3.25,4)
    for(let i=0;i<4;i++){
      const a=i*PI/2
      for(const u of [-.94,.94]){
        // Embed the backs in the taper, with a projecting sill and lintel.
        const windowPart=(c,y,v,w,h,d)=>box(c,u*cos(a)+v*sin(a),y,v*cos(a)-u*sin(a),w,h,d,a)
        windowPart(oak,1.66,1.36,.35,1.09,.205)
        windowPart(stone,1.56,1.48,.46,.1,.18)
        windowPart(stone,2.75,1.34,.46,.105,.18)
        windowPart(bronze,1.66,1.47,.03,1.09,.035)
        windowPart(bronze,2.34,1.47,.35,.035,.035)
      }
      banner(sin(a)*1.31,3.09,cos(a)*1.31,a)
    }
    // A vertical inset portal against the sloping square shaft.
    box(stone,0,.68,1.45,1.06,2.16,.33)
    for(let j=-3;j<=3;j++)box(oak,j*.15,.68,1.63,.146,2.16,.08)
    for(const side of [-1,1]){
      for(let j=0;j<9;j++)box(j%2?stone:marble,side*.6,.68+j*.24,1.47,.15,.237,.49)
    }
    for(const y of [.91,1.59,2.53])box(bronze,0,y,1.68,1.02,.054,.03)
    box(bronze,.36,1.69,1.71,.057,.17,.065)
    box(stone,0,2.84,1.46,1.47,.17,.56)
    box(bronze,0,3.01,1.46,1.52,.055,.59)
    for(let i=0;i<3;i++)box(i===1?bronze:stone,0,3.93+i*.118,0,2.54+.19*i,.12,2.54+.19*i)
    drum(marble,0,4.28,0,1.27,1.01,2.6,8)
    for(let i=0;i<8;i++){
      const a=i*PI/4
      box(oak,1.075*sin(a),5.18,1.075*cos(a),.31,1.04,.14,a)
      box(bronze,1.145*sin(a),5.1,1.145*cos(a),.39,.08,.14,a)
      // Posts sit on the corners of the octagonal gallery. Each railing
      // follows one face, leaving a continuous aisle around the brazier.
      const radius=1.45,mid=radius*cos(PI/8),span=2*radius*sin(PI/8)
      const x=radius*sin(a+PI/8),z=radius*cos(a+PI/8)
      for(const h of [.12,.55,1.04])
        box(bronze,mid*sin(a),lantern+h,mid*cos(a),span,.06,.065,a)
      for(const u of [-.26,0,.26])
        box(bronze,mid*sin(a)+u*cos(a),lantern+.18,mid*cos(a)-u*sin(a),.038,.86,.038,a)
      drum(stone,x,lantern,z,.104,.085,2.18,8)
      for(const y of [lantern,roof-.11])drum(bronze,x,y,z,.135,.135,.11,8)
    }
    drum(stone,0,6.88,0,1.08,1.72,.27,8)
    drum(bronze,0,lantern,0,.46,.39,.69)
    drum(bronze,0,lantern+.69,0,.39,.57,.23)
    drum(0xffbb5b,0,lantern+.92,0,.38,.04,.94)
    drum(bronze,0,roof,0,1.67,1.67,.1,8)
    drum(turquoise,0,roof+.1,0,1.67,.18,.56,8)
    drum(bronze,0,roof+.66,0,.18,.01,.46)
  }else if(kind==='colosseum'){
    // Enlarge the footprint by adding bays and rows. Only the axes of
    // the ellipse vary, never the height of a person or an entire model.
    const outer=continental?11.95:3.98,inner=continental?9.9:2.15
    const sand=continental?4.52:1.71,segments=continental?96:48
    drum(base,0,-.08,0,outer-.02,outer-.02,arenaFloor+.08,segments)
    drum(0xd7b588,0,arenaFloor,0,sand,sand,.025,segments)
    const span=continental?.8:.69,spring=1.86,wall=continental?11.33:3.45
    // Each arch includes two half piers. Mitre their outer edges so the
    // adjacent bays meet without narrowing the opening towards the arena.
    const profile=new T.Shape()
    profile.moveTo(-1,0)
    profile.lineTo(-span,0)
    profile.lineTo(-span,spring)
    profile.absarc(0,spring,span,PI,0,true)
    profile.lineTo(span,0)
    profile.lineTo(1,0)
    profile.lineTo(1,storey-.14)
    profile.lineTo(-1,storey-.14)
    const arc=new T.ExtrudeGeometry(profile,{depth:.53,bevelEnabled:false,curveSegments:continental?5:7}).translate(0,0,-.265)
    const vertices=arc.attributes.position
    for(let i=0;i<vertices.count;i++){
      const x=vertices.getX(i)
      if(Math.abs(x)>.99)vertices.setX(i,x*(wall+vertices.getZ(i))*Math.tan(pitch/2))
    }
    arc.computeVertexNormals()
    const course=(r1,r2,h)=>new T.LatheGeometry(
      [[r2,0],[r2,h],[r1,h],[r1,0],[r2,0]].map(([x,y])=>new T.Vector2(x,y)),segments)
    const cornice=course(inner,outer-.03,.15),rail=course(inner,inner+.13,1.05)
    const frieze=course(outer-.09,outer,.058),coping=course(inner-.03,inner+.14,.08)
    for(let level=0;level<levels;level++){
      const y=arenaFloor+level*storey
      for(let j=0;j<bays;j++){
        const a=j*pitch,k=a+pitch/2
        place(arc,j%(bays/4)?stone:marble,wall*sin(a),y,wall*cos(a),1,1,1,a)
        if(continental){
          const x=11.73*sin(k),z=11.73*cos(k)
          box(stone,x,y,z,.32,.16,.28,k)
          drum(marble,x,y+.16,z,.13,.115,storey-.44,8)
          box(bronze,x,y+storey-.28,z,.32,.14,.28,k)
          box(marble,11.62*sin(a),y+spring+span,11.62*cos(a),.28,.115,.14,a)
        }else column(3.82*sin(k),y,3.82*cos(k),storey-.14,.104)
        // Individual facing stones follow the semicircle on each flat bay.
        if(!continental)for(let i=0;i<9;i++){
          const theta=(i+.5)*PI/9,u=.75*cos(theta),keystone=i===4
          box(keystone?bronze:i%2?stone:marble,3.738*sin(a)+u*cos(a),
            y+spring+.75*sin(theta)-.1155,3.738*cos(a)-u*sin(a),
            .108,.231,keystone?.115:.065,a,theta)
        }
        if(level){
          box(stone,wall*sin(a),y,wall*cos(a),2*span+.08,.97,.17,a)
          box(bronze,wall*sin(a),y+.97,wall*cos(a),2*span+.1,.085,.22,a)
          if(j%(continental?4:3)===0)banner((wall+.1)*sin(a),y+.095,(wall+.1)*cos(a),a)
        }
      }
      place(cornice,marble,0,y+storey-.15,0)
      place(frieze,bronze,0,y+storey-.105,0)
    }
    // Sector ends are closed at the stairs. The other four gaps face
    // the main entrances and stay clear all the way down to the sand.
    function sector(r,width,h,from,to,facets=5){
      const section=new T.Shape()
      section.absarc(0,0,r+width,from,to,false)
      section.absarc(0,0,r,to,from,true)
      return new T.ExtrudeGeometry(section,{depth:h,bevelEnabled:false,curveSegments:facets}).rotateX(-PI/2)
    }
    function repeat(shape,c,y){
      for(let i=0;i<4;i++)place(shape,c,0,y,0,1,1,1,i*PI/2)
    }
    if(continental){
      // Six benches of 46 cm each flank the eighteen risers. The upper
      // promenade begins 16 cm above the final tread. Leave its rail open
      // only at the four diagonal landings.
      const aisle=.119,front=.165
      repeat(sector(inner,.13,1.05,aisle-PI/4,PI/4-aisle,12),stone,arenaFloor+storey)
      place(rail,stone,0,arenaFloor+2*storey,0)
      place(coping,marble,0,arenaFloor+2*storey+.98,0)
      for(let row=0;row<6;row++){
        const r=4.5+row*.9,h=(row+1)*.46
        for(const [a,b] of [[front,PI/4-aisle],[PI/4+aisle,PI/2-front]])
          repeat(sector(r,.9,h,a,b),row%2?stone:marble,arenaFloor)
        for(let j=0;j<3;j++)
          repeat(sector(r+j*.3,.3,h-(2-j)*.46/3,PI/4-aisle,PI/4+aisle,2),base,arenaFloor)
      }
    }else{
      place(rail,stone,0,arenaFloor+storey,0)
      place(coping,marble,0,arenaFloor+storey+.98,0)
      for(let row=0;row<2;row++)
        repeat(sector(1.69+row*.74,.74,.45*(row+1),PI/8,3*PI/8),row?stone:marble,arenaFloor)
    }
  }else throw new RangeError('unknown wonder')
  const cone=(c,x,y,z,r,h,sides=8,yaw=0)=>place(new T.ConeGeometry(r,h,sides),c,x,y+h/2,z,1,1,1,yaw)
  const orb=(c,x,y,z,r)=>place(new T.SphereGeometry(r,10,7),c,x,y,z)
  const ring=(c,x,y,z,r,tube)=>place(new T.TorusGeometry(r,tube,6,24).rotateX(PI/2),c,x,y,z)
  if(style===1){
    if(kind==='babel'){
      for(const x of [-1.17,1.17])for(const z of [-1.4,.77]){
        drum(stone,x,5.42,z,.19,.16,.34,8)
        cone(turquoise,x,5.76,z,.22,.46,8)
        orb(bronze,x,6.25,z,.05)
      }
      drum(stone,0,7.05,-.32,.46,.36,.7,8)
      cone(turquoise,0,7.75,-.32,.5,1.5,8)
      orb(bronze,0,9.3,-.32,.09)
    }else if(kind==='ishtar'){
      for(const side of [-1,1]){
        drum(stone,side*1.99,4.18,0,.88,.86,.5,8)
        cone(turquoise,side*1.99,4.68,0,1.0,1.35,8)
        orb(bronze,side*1.99,6.1,0,.075)
        for(const z of [-.7,.7])box(stone,side*3.05,.18,z,.26,2.5,.7)
      }
    }else if(kind==='zeus'){
      drum(stone,0,4.1,0,.62,.48,.7,8)
      cone(turquoise,0,4.8,0,.58,1.45,8)
      orb(bronze,0,6.32,0,.075)
      for(const sx of [-1,1])for(const sz of [-1,1]){
        const x=sx*1.55,z=sz*2.45
        box(stone,x,3.32,z,.34,1.5,.34)
        cone(turquoise,x,4.82,z,.3,.55,8)
      }
    }else if(kind==='alexandria'){
      for(const side of [-1,1]){
        const x=side*2.35,z=2.05
        box(stone,x,.31,z,.56,3.35,.56)
        box(stone,x,3.66,z,.68,.14,.68)
        cone(turquoise,x,3.8,z,.48,.9,8)
        orb(bronze,x,4.77,z,.06)
      }
      drum(stone,0,4.84,-.99,.42,.36,.45,8)
      cone(turquoise,0,5.29,-.99,.43,1.05,8)
      orb(bronze,0,6.4,-.99,.07)
    }else if(kind==='pharos'){
      for(const sx of [-1,1])for(const sz of [-1,1]){
        const x=sx*2.02,z=sz*2.02
        box(stone,x,.17,z,.46,2.58,.46)
        box(stone,x,2.75,z,.56,.12,.56)
        cone(turquoise,x,2.87,z,.4,.68,8)
        orb(bronze,x,3.57,z,.06)
      }
      box(bronze,0,roof+.73,0,.07,1.1,.07)
      box(bronze,0,roof+1.32,0,.55,.06,.06)
      orb(bronze,0,roof+1.83,0,.07)
    }else{
      for(let i=0;i<4;i++){
        const a=(i*bays/4+.5)*pitch,r=continental?crown:3.35,x=r*sin(a),z=r*cos(a)
        box(stone,x,parapet,z,.62,1.05,.95,a)
        box(stone,x,parapet+1.05,z,.74,.14,1.05,a)
        cone(turquoise,x,parapet+1.19,z,.48,.78,8)
      }
    }
  }else if(style===2){
    if(kind==='babel'){
      for(const x of [-1.17,1.17])for(const z of [-1.4,.77]){
        box(brick,x,5.42,z,.26,.81,.26)
        box(bronze,x,6.23,z,.32,.11,.32)
      }
      box(brick,0,7.05,-.32,.55,1.75,.55)
      box(bronze,0,7.83,-.32,.62,.06,.62)
      box(bronze,0,8.8,-.32,.65,.14,.65)
      box(bronze,0,8.94,-.32,.38,.07,.38)
    }else if(kind==='ishtar'){
      for(const side of [-1,1]){
        box(brick,side*1.99,4.62,0,.46,1.7,.46)
        for(const y of [5.15,5.82])box(bronze,side*1.99,y,0,.52,.06,.52)
        box(bronze,side*1.99,6.32,0,.56,.12,.56)
        box(bronze,side*3.08,.18,0,.22,2.2,.9)
      }
    }else if(kind==='zeus'){
      for(const side of [-1,1]){
        const x=side*1.45,z=side*1.8
        box(brick,x,3.5,z,.44,2.7,.44)
        for(const y of [4.3,5.2,5.9])box(bronze,x,y,z,.5,.065,.5)
        box(bronze,x,6.2,z,.52,.13,.52)
        box(bronze,x,6.33,z,.32,.07,.32)
      }
      box(bronze,0,4.24,0,.55,.085,5.7)
    }else if(kind==='alexandria'){
      for(const side of [-1,1]){
        const x=side*2.45,z=-1.9
        box(brick,x,.31,z,.46,4.9,.46)
        for(const y of [1.4,2.6,3.8,4.8])box(bronze,x,y,z,.52,.07,.52)
        box(bronze,x,5.21,z,.55,.13,.55)
        box(bronze,x,5.34,z,.34,.07,.34)
      }
    }else if(kind==='pharos'){
      box(brick,2.38,.17,.55,.5,4.33,.5)
      for(const y of [1.2,2.2,3.2,4.1])box(bronze,2.38,y,.55,.56,.07,.56)
      box(bronze,2.38,4.5,.55,.58,.13,.58)
      box(bronze,2.38,4.63,.55,.36,.07,.36)
      ring(bronze,0,6.63,0,1.01,.075)
      ring(bronze,0,roof+.49,0,.61,.05)
    }else{
      for(let i=0;i<4;i++){
        const a=(i*bays/4+.5)*pitch,r=continental?crown:3.28,x=r*sin(a),z=r*cos(a)
        box(brick,x,parapet,z,.44,1.52,.44,a)
        for(const y of [.15,.78,1.32])box(bronze,x,parapet+y,z,.5,.07,.5,a)
        box(bronze,x,parapet+1.52,z,.52,.13,.52,a)
        box(bronze,x,parapet+1.65,z,.34,.07,.34,a)
      }
    }
  }else if(style===3){
    if(kind==='babel'){
      box(lapis,0,7.05,-.32,1.05,.95,1.05)
      box(bronze,0,8,-.32,1.22,.1,1.22)
      box(lapis,0,8.1,-.32,1.0,.06,1.0)
      box(bronze,0,8.1,-.32,.075,1.55,.075)
      for(const y of [8.71,9.21])box(bronze,0,y,-.32,1.1,.04,.04)
      box(lapis,0,8.49,-.32,.55,.16,.55)
    }else if(kind==='ishtar'){
      for(const side of [-1,1]){
        box(lapis,side*1.99,4.18,0,1.1,1.1,1.1)
        box(bronze,side*1.99,5.28,0,1.3,.06,1.3)
        box(bronze,side*1.99,5.34,-.4,.07,1.4,.07)
        for(const y of [5.85,6.25])box(bronze,side*1.99,y,-.4,.75,.035,.035)
        box(lapis,side*1.99,5.5,.4,.55,.22,.55)
        box(bronze,side*3.02,.18,0,.18,2.4,.92)
      }
    }else if(kind==='zeus'){
      for(const side of [-1,1])
        box(lapis,side*.98,3.76,0,1.55,.045,4.8,0,-side*.416)
      box(lapis,0,4.14,0,1.2,.55,1.2)
      box(bronze,0,4.69,0,1.4,.1,1.4)
      box(lapis,0,4.79,0,.95,.06,.95)
      box(bronze,0,4.85,0,.07,1.4,.07)
      for(const y of [5.4,5.85])box(bronze,0,y,0,.85,.035,.035)
      box(lapis,0,5.15,0,.35,.18,.35)
    }else if(kind==='alexandria'){
      for(const side of [-1,1]){
        box(lapis,side*1.91,2.976,0,1.25,.055,4.25)
        for(const z of [-1.5,-.5,.5,1.5])box(bronze,side*1.91,3.031,z,1.3,.03,.04)
      }
      box(lapis,0,4.8,-.99,.5,.55,.5)
      box(bronze,0,5.35,-.99,.62,.08,.62)
      box(bronze,0,5.43,-.99,.06,1.35,.06)
      for(const y of [6,6.45])box(bronze,0,y,-.99,.85,.035,.035)
      box(lapis,0,5.65,-.99,.32,.16,.32)
    }else if(kind==='pharos'){
      for(const sx of [-1,1])for(const sz of [-1,1])
        box(lapis,sx*1.08,4.28,sz*1.08,.58,.055,.58)
      box(bronze,0,roof+.79,0,.07,1.55,.07)
      for(const y of [roof+1.42,roof+1.92])box(bronze,0,y,0,.9,.04,.04)
      box(lapis,0,roof+1.17,0,.55,.2,.55)
      orb(bronze,0,roof+2.37,0,.065)
    }else{
      ring(bronze,0,parapet+.2,0,crown,.11)
      for(let i=0;i<8;i++){
        const a=i*PI/4,x=crown*sin(a),z=crown*cos(a)
        box(bronze,x,parapet,z,.09,.22,.09,a)
      }
      for(let i=0;i<4;i++){
        const a=i*PI/2,x=crown*sin(a),z=crown*cos(a)
        box(lapis,x,parapet+.31,z,1.15,.055,.55,a)
      }
      for(let i=0;i<4;i++){
        const a=PI/4+i*PI/2,r=continental?crown:3.35,x=r*sin(a),z=r*cos(a)
        box(bronze,x,parapet,z,.12,1.7,.12,a)
        box(lapis,x,parapet+1.7,z,.5,.22,.32,a)
      }
    }
  }
  const height=Math.max(...[...batches.values()].flatMap(b=>b.parts.map(part=>part.top)))
  if(['babel','ishtar','pharos','colosseum'].includes(kind))root.userData.barHeight=height+.5
  for(const [name,b] of batches){
    const geometry=new T.BufferGeometry()
    for(const key of ['position','normal','color','uv'])
      geometry.setAttribute(key,new T.Float32BufferAttribute(b[key],key==='uv'?2:3))
    // Keep every beam, column and roof intact. Draw complete pieces from
    // bottom to top without rebuilding vertices for every construction tick.
    const sorted=[],limits=Array(21).fill(0)
    for(const part of b.parts.sort((a,b)=>a.top-b.top)){
      for(let j=part.start;j<part.end;j++)sorted.push(b.index[j])
      const stage=Math.max(1,Math.ceil(part.top/height*20))
      for(let j=stage;j<=20;j++)limits[j]=sorted.length
    }
    geometry.setIndex(sorted)
    stages.set(geometry,{limits,variants:new Map()})
    if(kind==='colosseum')geometry.scale(1,1,arenaAspect)
    const mesh=new T.Mesh(geometry,finish(name))
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name=kind+'-'+name
    root.add(mesh)
  }
  return root
}

export function wonderModel(kind,color,epoch=3,wonders=1){
  const continental=kind==='colosseum'&&wonders===2
  const style=epochStyle(epoch),key=kind+':'+style+(continental?':continental':'')
  if(!templates.has(key))templates.set(key,build(kind,style,continental))
  const root=templates.get(key).clone()
  if(!dyes.has(color)){
    const dye=finish('reed').clone()
    dye.color.set(color)
    dyes.set(color,dye)
  }
  root.getObjectByName(kind+'-reed').material=dyes.get(color)
  return root
}

// Imported wonders have no separate pieces. Order their triangles by the
// highest corner, so that the walls rise course by course.
export function stageTriangles(geometry,height){
  const {index,attributes:{position}}=geometry,tops=[]
  for(let i=0;i<index.count;i+=3){
    const corners=[index.getX(i),index.getX(i+1),index.getX(i+2)]
    tops.push({corners,top:Math.max(...corners.map(j=>position.getY(j)))})
  }
  tops.sort((a,b)=>a.top-b.top)
  const limits=Array(21).fill(0)
  tops.forEach(({top},i)=>{
    for(let j=Math.min(20,Math.max(1,Math.ceil(top/height*20)));j<=20;j++)limits[j]=3*(i+1)
  })
  geometry.setIndex(tops.flatMap(t=>t.corners))
  stages.set(geometry,{limits,variants:new Map()})
}

// A draw range belongs to its geometry. Only the small range wrappers are
// phase-specific, so two construction sites never alter each other's mesh.
export function wonderProgress(root,fraction){
  const level=Math.min(20,Math.max(0,Math.ceil(fraction*20)))
  root.traverse(mesh=>{
    const base=mesh.userData.fullGeometry??mesh.geometry
    const plan=stages.get(base)
    if(!plan)return
    mesh.userData.fullGeometry=base
    if(level===20){mesh.geometry=base;return}
    if(!plan.variants.has(level)){
      const part=new T.BufferGeometry()
      for(const [key,value] of Object.entries(base.attributes))part.setAttribute(key,value)
      part.setIndex(base.index)
      part.setDrawRange(0,plan.limits[level])
      plan.variants.set(level,part)
    }
    mesh.geometry=plan.variants.get(level)
  })
}
