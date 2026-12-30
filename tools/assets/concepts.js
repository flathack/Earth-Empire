// Original silhouette studies for the production brief. Geometry is deliberately
// separate from game entities and uses local studio units, not collision radii.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {person,detail,pose} from '../../web/people.js'

const pi=Math.PI,side=[-1,1]
const dark=0x343b3c,black=0x191f24,steel=0x64737a,silver=0x9ca9ad,white=0xe6e1d1,
  wood=0x945930,oak=0xb58451,hull=0x522f1c,red=0x973d29,glass=0x23485c,gold=0xd6a147,
  light=0xfac56f,blue=0x477ca2,teal=0x58abac,olive=0x626647
const paints=[0x697252,0x59726d,0x9f7849,0x515e69,0x74818e,0x686240,0x6a8071,0x506073]
const up=new T.Vector3(0,1,0)
const materials=new Map()
function material(color){
  if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({
    color,metalness:[steel,silver,dark,gold].includes(color)?.36:.09,
    roughness:color===glass?.23:.67,side:T.DoubleSide
  }))
  return materials.get(color)
}
export function concept({id,shape,design=[],epoch}){
  const root=new T.Group()
  root.name=id
  const hash=[...id].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,0)
  const paint=paints[hash%paints.length]
  function mesh(geo,color,x=0,y=0,z=0){
    const m=new T.Mesh(geo,material(color))
    m.position.set(x,y,z)
    m.castShadow=m.receiveShadow=true
    root.add(m)
    return m
  }
  function box(c,x,y,z,w,h,d,r=0){
    return mesh(r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),c,x,y,z)
  }
  function ball(c,x,y,z,w,h,d){
    const m=mesh(new T.SphereGeometry(1,24,16),c,x,y,z)
    m.scale.set(w,h,d)
    return m
  }
  function tube(c,x,y,z,r,h,t=r,n=20){
    return mesh(new T.CylinderGeometry(t,r,h,n),c,x,y,z)
  }
  function rod(c,a,b,r,t=r,n=12){
    const v=new T.Vector3(...a),d=new T.Vector3(...b).sub(v)
    const m=tube(c,...v.addScaledVector(d,.5).toArray(),r,d.length(),t,n)
    m.quaternion.setFromUnitVectors(up,d.normalize())
    return m
  }
  function hoop(c,x,y,z,r,t){
    return mesh(new T.TorusGeometry(r,t,8,48),c,x,y,z)
  }
  function slab(c,points,y,h){
    const outline=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)))
    const g=new T.ExtrudeGeometry(outline,{depth:h,bevelEnabled:false})
    return mesh(g.rotateX(-pi/2),c,0,y,0)
  }
  function wheels(x,y,z,r){
    for(const s of side){
      const hub=(c,from,to,size)=>rod(c,[s*(x+from),y,z],[s*(x+to),y,z],size,size,24)
      hub(black,-.17,.17,r)
      hub(paint,.16,.19,r*.75)
      hub(steel,.19,.23,r*.43)
      hub(dark,.23,.25,r*.23)
      for(let i=0;i<6;i++)ball(silver,s*(x+.205),y+Math.sin(i*pi/3)*r*.56,z+Math.cos(i*pi/3)*r*.56,.021,.021,.021)
    }
  }
  function radar(x,y,z,r){
    const a=mesh(new T.SphereGeometry(r,28,12,0,2*pi,pi*.61,pi*.39),silver,x,y,z)
    a.rotation.x=.96
    for(const s of side)rod(dark,[x+s*r*.82,y,z],[x,y+r*.49,z+r*.61],r*.026)
    ball(gold,x,y+r*.49,z+r*.61,r*.085,r*.085,r*.085)
  }
  function gun(x,y,z,r,length,angle=0){
    const at=v=>[x,y+Math.sin(angle)*v,z+Math.cos(angle)*v]
    rod(dark,at(0),at(length),r,r*.75)
    rod(steel,at(0),at(.44*length),r*1.35,r*1.21)
    rod(dark,at(.89*length),at(length),r*1.07)
    rod(black,at(length),at(length+.005),r*.74)
  }
  if(shape==='tank'||shape==='truck'){
    const truck=shape==='truck',hover=id==='hover-armor',boxy=id==='box-armor',lozenge=id==='lozenge-armor'
    const heavy=id==='ore-hauler',short=id==='dune-rover',long=id==='mobile-interceptor'
    const h=boxy?1.8:lozenge?1.42:1.04
    const l=truck?(short?3.5:long?6.6:5):lozenge?5.3:4.7
    box(dark,0,.67,0,2,.61,l-.17,.13)
    if(truck){
      const n=long?4:short?2:3,r=heavy?.58:.43
      for(let i=0;i<n;i++)wheels(1.05,r,i===0?l*.34:-l*.37+(i-1)*r*2.15,r)
      const cabin=heavy?1.52:1.24
      box(paint,0,1.04,0,2.38,.22,l,.06)
      box(paint,0,1.44,l*.31,2,.64,cabin,.08)
      box(glass,0,2,l*.31,1.92,.56,cabin-.1,.1)
      box(paint,0,2.31,l*.31,2.07,.15,cabin+.04,.05)
      for(const s of side){
        for(const z of side)box(paint,.9*s,2,l*.31+.44*cabin*z,.13,.61,.12)
        ball(light,.79*s,1.37,l*.31+cabin*.5,.1,.1,.06)
        box(dark,.72*s,1.17,l*.48,.6,.16,.22)
      }
      box(black,0,1.4,l*.31+cabin*.5,.98,.46,.05)
      for(let i=-3;i<=3;i++)box(steel,.13*i,1.4,l*.31+cabin*.5+.03,.045,.41,.035)
      if(long){
        for(const s of side)for(let i=0;i<2;i++)rod(i?olive:steel,[s*.46,1.52+i*.57,.4],[s*.46,2.62+i*.57,-3.22],.32)
        box(dark,0,1.35,-1.34,1.4,.51,1.15)
      }else if(short){
        box(paint,0,1.42,-.8,2,.6,1.69,.13)
        rod(black,[0,1.68,-1],[0,2.61,-1],.07)
        box(steel,0,2.6,-1,.54,.27,.39,.065)
        ball(glass,0,2.6,-.81,.12,.12,.07)
      }else{
        const depth=heavy?1.4:.75
        for(const s of side){
          box(heavy?gold:wood,s*1.07,1.15+depth/2,-.89,.12,depth,3.15).rotation.z=-s*.09
          for(let i=0;i<4;i++)box(dark,s*1.16,1.15+depth/2,-2.36+i*.97,.06,depth,.08)
        }
        for(const z of [-2.4,.6])box(heavy?gold:wood,0,1.15+depth/2,z,2.1,depth,.12)
        if(id==='ore-rover'){
          rod(gold,[.7,1.2,-1],[.7,3,-2],.16)
          rod(gold,[.7,3,-2],[.7,2.5,-3.1],.13)
          box(dark,.7,2.19,-3.1,.61,.61,.56,.11)
        }else if(!heavy)for(let i=0;i<3;i++)hoop(steel,0,1.15,-2.3+1.4*i,1.04,.034).scale.y=1.48
      }
    }else{
      const width=lozenge?1.03:1.11
      for(const s of side){
        const x=s*width
        if(hover){
          for(const d of side){
            tube(dark,x,.35,d*1.5,.57,.45,.51)
            hoop(teal,x,.16,d*1.5,.51,.055).rotation.x=pi/2
          }
          continue
        }
        box(black,x,h/2,0,.58,h,l,.23)
        for(let i=0;i<25;i++){
          const z=(i-12)*(l-.34)/24
          box(dark,x,h+.013,z,.62,.07,.131)
          box(dark,x,.04,z,.62,.07,.131)
        }
        if(lozenge){
          box(paint,x*1.31,1.12,.32,.71,.88,1.81,.13)
          gun(x*1.39,1.18,.88,.084,1.48)
        }
      }
      if(!hover)for(let j=0;j<6;j++)wheels(width+.17,.46,(j-2.5)*.731,.362)
      const high=boxy?1.52:.57
      box(paint,0,h+high/2-.16,.02,2.36,high,l-.41,.17)
      box(paint,0,h+.1,l*.44,2.32,.15,.83).rotation.x=.42
      for(const s of side){
        box(paint,s*1.19,h+.14,0,.58,.12,l-.16)
        for(let i=0;i<6;i++)box(s%2&&i%2?dark:paint,s*1.41,h-.012,.69*(i-2.5),.084,.3,.65,.025)
        ball(light,.92*s,h+.28,l*.43,.097,.097,.067)
        box(dark,.68*s,h+high-.145,-1.55,.65,.07,.75)
        for(let j=0;j<6;j++)box(steel,.68*s,h+high-.1,-1.83+j*.11,.6,.027,.039)
      }
      const top=h+high-.16
      if(boxy||lozenge){
        box(steel,0,top+.15,-.38,1.03,.37,1.2,.09)
        if(boxy){
          gun(0,h+.51,1.9,.105,1.18)
          for(let i=-2;i<=2;i++)box(black,i*.38,top-.32,l*.46,.25,.081,.05)
        }
      }else if(id==='sensor-flak'||id==='track-flak'){
        tube(dark,0,top+.18,0,.75,.35,.64)
        box(paint,0,top+.61,0,1.24,.66,1.15,.15)
        if(id==='sensor-flak')radar(0,top+1.45,-.22,.72)
        for(const s of side)for(let i=0;i<2;i++)gun(.72*s,top+.51+i*.31,.1,id==='sensor-flak'?.16:.076,1.86,.68)
      }else{
        const modern=['XII','XIII','XIV'].includes(epoch),flame=id==='flame-armor'
        tube(black,0,top+.045,.21,.76,.14)
        if(id==='cast-armor')ball(olive,0,top+.25,.13,1.09,.57,1.06)
        else box(paint,0,top+.43,-.04,modern?2.16:1.74,.72,modern?2.15:1.67,.17)
        if(modern)for(const s of side)box(steel,s*.61,top+.4,1,.97,.45,.59,.056).rotation.y=.26*s
        gun(0,top+.44,.66,.097,flame?1:modern?3.15:2.08)
        tube(dark,.39,top+.81,-.19,.32,.1)
        tube(paint,.39,top+.91,-.19,.27,.1)
        box(glass,.39,top+.92,.07,.27,.069,.056)
        rod(black,[-.56,top+.6,-.52],[-.56,top+1.73,-.65],.022,.008)
        if(flame)for(const x of side)rod(red,[x*.63,top+.27,-2],[x*.63,top+.27,-1],.25)
        if(id==='nano-armor'||hover)for(const s of side)box(teal,.83*s,top+.49,1.3,.48,.06,.045)
      }
    }
  }else if(shape==='mech'){
    const upg=id.endsWith('-ii'),beam=id.includes('beam'),optic=id.includes('optic'),assault=id.includes('assault'),breach=id.includes('breacher')
    const body=id==='repair-mech'?white:upg?silver:paint,wide=assault||breach||upg?.95:.76
    const y=beam?2.72:assault?1.84:2.19
    box(dark,0,y-.61,0,1.16,.41,.72,.16)
    box(body,0,y,0,wide*1.72,1.07,1.06,.22)
    for(const s of side){
      const x=s*.48
      box(black,x,.17,.12,.56,.31,.99,.1)
      const foot=[x,.27,0],knee=[x*1.1,y*.41,.24],hip=[x,y-.53,0]
      rod(dark,hip,knee,.245,.18)
      rod(steel,knee,foot,.21,.12)
      rod(body,knee,[x,.42,.23],upg?.283:.222,.145,7)
      ball(dark,...knee,.25,.26,.23)
      ball(black,s*wide,y+.12,0,.28,.29,.26)
      box(body,s*wide,y+.29,0,upg?.78:.58,.49,.8,.119)
      rod(dark,[s*wide,y+.11,0],[s*wide*1.26,y-.55,.07],.15)
      const ax=s*wide*1.27
      if(assault||id==='drone-mech'){
        box(dark,ax,y+.61,0,.71,.63,1.14,.077)
        for(const j of side)for(const k of side)rod(steel,[ax+.15*j,y+.61+k*.13,.47],[ax+.15*j,y+.61+k*.13,.69],.094)
      }
      if(breach)box(body,ax,y-.69,.31,upg?.69:.52,1.12,.76,.16)
      else if(beam)for(let j=0;j<(upg?2:1);j++)gun(ax,y-.55+.24*j,0,.107,1.46)
      else for(const j of side)rod(gold,[ax,y-.55,.01],[ax+j*.14,y-.69,.51],.086,.034)
      if(id==='disruptor-mech'||upg)for(let i=0;i<3;i++)box(dark,x,y+.51,-.39+i*.14,.12,.64-i*.1,.065)
    }
    const r=optic?.49:.25
    rod(black,[0,y+.11,.41],[0,y+.11,.69],r)
    ball(optic?light:teal,0,y+.11,.68,r*.75,r*.75,.1)
    if(id==='field-mech')hoop(gold,0,y+.81,-.39,.76,.085)
    if(id==='relay-mech')for(let i=-1;i<=1;i++)rod(gold,[i*.44,y+.48,0],[i*.58,y+1.46,0],.075,.03)
    if(id==='siege-mech')gun(0,y+.68,-.46,.21,2.4,.44)
  }else if(shape==='plane'){
    const [engines,sweep,layers,form]=design
    const jet=id.startsWith('jet-')||id.startsWith('delta-')||form==='nano'
    const wing=form==='wing',heavy=['range','heavy','glass','cargo','float'].includes(form)
    const w=heavy?4.7:layers>1?2.54:wing?4.06:2.81
    const l=heavy?3.7:wing?1.69:layers>1?1.93:2.8
    const c=wing||form==='stealth'?dark:form==='nano'?white:jet?steel:form==='navy'?blue:paint
    const rw=wing?.72:heavy?.48:jet?.37:.34
    const fin=(x,y,z,h)=>{const f=box(c,x,y,z,.089,h,.72,.03);f.rotation.x=-.57;return f}
    ball(c,0,0,0,rw,wing?.251:heavy?.51:.38,l)
    if(!wing){
      const zz=-l*.77
      box(c,0,.045,zz,w*.73,.071,.54,.035)
      if(form==='boom'){
        for(const s of side){
          rod(c,[s*1.03,0,zz],[s*1.03,0,.38],.093,.218)
          fin(s*1.03,.26,zz,.89)
        }
      }else if(jet){
        for(const s of side)fin(s*.34,.43,zz,.84).rotation.z=-s*.32
      }else fin(0,.35,zz,.81)
    }
    const cockpitZ=l*(layers>1?.05:jet?.4:.52),cy=heavy?.34:wing?.19:.33
    ball(glass,0,cy,cockpitZ,rw*.72,.21,.56)
    for(const z of [-.22,.13])ball(c,0,cy,cockpitZ+z,rw*.7,.21,.034)
    for(const s of side){
      const chord=wing?2.65:heavy?1.41:jet?1.67:.89
      const rootZ=wing?1.27:layers>1?.51:jet?.85:.86
      const tipZ=rootZ-w*sweep
      for(let j=0;j<layers;j++){
        const base=layers>1?j*.63-.21:form==='float'?.66:0
        slab(c,[[0,rootZ],[s*w,tipZ],[s*w,tipZ-chord*.37],[s*w*.84,tipZ-chord*.49],
          [s*w*.4,rootZ-w*.4*sweep-chord*.81],[0,rootZ-chord]],base,.083)
        const x=s*w*.8
        const stripe=jet?dark:gold
        slab(stripe,[[x,rootZ-.8*w*sweep],[x+s*.093,rootZ-(.8*w+.093)*sweep],[x+s*.093,rootZ-(.8*w+.093)*sweep-chord*.47],[x,rootZ-.8*w*sweep-chord*.47]],base+.084,.008)
        if(j)for(const edge of [0,.38]){
          rod(hull,[x,base-.63,tipZ-edge],[x,base+.04,tipZ-edge],.026)
          rod(black,[x,base,tipZ-edge],[s*.36,base-.63,rootZ-edge],.009)
        }
      }
      if(form==='float'){
        ball(c,s*w*.86,-.11,.16,.13,.17,.72)
        for(const z of [0,.31])rod(dark,[s*w*.86,-.1,z],[s*w*.86,.71,z],.035)
        rod(steel,[s*.25,0,.33],[s*2,.68,.33],.055)
      }
      if(['pods','strike','support'].includes(form))for(let j=0;j<(form==='pods'?1:2);j++){
        const x=s*(1.16+j*.63)
        box(dark,x,-.11,.1,.09,.28,.46)
        ball(white,x,-.29,.21,.097,.097,.69)
      }
      if(form==='delta')box(c,s*.57,.08,1.43,.93,.068,.37).rotation.y=s*.37
      if(form==='deck'||form==='nano'){
        box(c,s*(w-.045),.146,tipZ-.22,.084,.38,.45).rotation.z=-s*.37
      }
      if(layers>1||form==='deck'){
        rod(dark,[s*.2,-.25,.25],[s*.5,-.69,.55],.04)
        rod(black,[s*.44,-.7,.55],[s*.56,-.7,.55],.19)
        ball(steel,s*.573,-.7,.55,.027,.077,.077)
      }
    }
    for(let i=0;i<engines;i++){
      const sign=i<engines/2?-1:1,step=Math.abs(i-(engines-1)/2)
      const x=step===0?0:sign*(engines>4?.76+.425*step:engines>2?.58+step:.99)
      const y=form==='float'?.77:form==='support'?.26:step===0?.025:-.133
      const z=jet?(form==='support'?-1.21:-Math.abs(x)*sweep-.14):step===0?l*.7:.34
      const r=engines===1&&!jet?.327:heavy?.239:.199
      rod(c,[x,y,z-.58],[x,y,z+.59],r*.78,r,24)
      rod(dark,[x,y,z+.55],[x,y,z+.66],r*1.02,r,24)
      if(jet)rod(black,[x,y,z+.66],[x,y,z+.68],r*.79)
      else{
        const blades=layers>1?2:4
        for(let j=0;j<blades;j++){
          const a=j*2*pi/blades+.56
          const at=v=>[x+Math.sin(a)*v,y+Math.cos(a)*v,z+.71]
          rod(black,at(.06),at(.68),.054,.031)
          rod(gold,at(.68),at(.743),.031,.02)
        }
        ball(silver,x,y,z+.7,.11,.11,.16)
      }
    }
  }else if(shape==='heli'){
    const twin=id==='rotor-lift',cargo=id==='rotor-cargo',sea=id==='rotor-sea'
    const attack=id==='rotor-assault'||id==='rotor-strike',drone=id==='rotor-escort'
    const broad=twin||cargo||sea
    const c=drone?white:sea?steel:paint
    ball(c,0,0,.27,broad?.73:.51,broad?.74:.59,broad?2.07:1.55)
    if(!drone)ball(glass,0,.145,broad?1.57:1.18,broad?.621:.461,.52,broad?.72:.69)
    for(const s of side){
      box(c,s*.49,.15,1.43,.11,.89,.113,.029).rotation.x=-.34
      rod(dark,[s*.33,-.29,.31],[s*.64,-.83,.41],.052)
      rod(black,[s*.65,-.83,-.95],[s*.65,-.83,1.12],sea?.136:.047)
      ball(steel,s*.41,.48,-.31,.25,.27,.87)
      if(broad)for(let i=-1;i<=1;i++)box(glass,s*.709,.11,.4*i,.045,.36,.33,.017)
      if(attack||id==='rotor-support'){
        box(c,s*.77,-.03,.27,1.16,.11,.46)
        for(let j=0;j<2;j++)rod(dark,[s*(.87+.34*j),-.25,-.11],[s*(.87+.34*j),-.25,.76],.136)
      }
    }
    if(!twin){
      rod(c,[0,0,-.6],[0,.32,-3.22],.35,.116)
      box(c,0,.61,-3.22,.12,.87,.41).rotation.x=-.4
      hoop(dark,.13,.77,-3.24,.39,.032).rotation.y=pi/2
      for(let i=0;i<3;i++)box(black,.13,.77,-3.24,.051,.77,.039).rotation.x=i*pi/3
    }
    if(cargo)box(c,0,.54,0,4,.17,.65)
    const rotors=twin?[[0,1.16,1.33],[0,1.38,-1.23]]:cargo?[[-1.95,1,0],[1.95,1,0]]:drone?[[0,1,0],[0,1.35,0]]:[[0,1.02,0]]
    for(const [x,y,z] of rotors){
      tube(steel,x,y-.34,z,.114,.76)
      tube(dark,x,y,z,.199,.14)
      for(let i=0;i<4;i++){
        const a=i*pi/2+y*2.35,l=cargo?1.59:twin?2.21:2.95
        const at=v=>[x+v*Math.sin(a),y,z+v*Math.cos(a)]
        box(black,...at(l/2),.12,.036,l).rotation.y=a
        box(gold,...at(l),.12,.039,.15).rotation.y=a
      }
    }
    if(id==='rotor-scout')ball(dark,0,1.21,0,.23,.22,.23)
    if(attack||drone||sea)ball(black,0,-.46,1.27,.211,.211,.196)
  }else if(shape==='balloon'){
    const long=id==='observation-balloon'
    for(let i=0;i<20;i++){
      const a=i*pi/10
      const shell=mesh(new T.SphereGeometry(1,5,24,a,pi/10),long?olive:i%4<2?red:oak,0,2.1,0)
      shell.scale.set(1,long?1:1.3,long?2.27:1)
      if(i%2===0)rod(hull,[Math.cos(a)*.21,.34,Math.sin(a)*.23],[Math.cos(a)*.84,1.58,Math.sin(a)*(long?1.97:.84)],.011)
    }
    box(wood,0,.23,0,.52,.45,.53,.06)
    box(hull,0,.44,0,.54,.074,.54)
    if(long)for(let i=0;i<2;i++)box(olive,0,2.1,-1.73,.14,2.41,.84,.069).rotation.z=i*pi/2
  }else if(['galley','sail','ship','carrier'].includes(shape)){
    const galley=shape==='galley',sailing=shape==='sail',carrier=shape==='carrier',old=galley||sailing
    const [a,b,fit]=design,w=carrier?1.26:galley?.64:sailing?1:.84
    const h=carrier?.93:galley?.37+.15*a:sailing?.43+.23*b:.75
    const outline=k=>[[0,4.35],[w*k,2.1],[w*k,-2.36],[w*k*.73,-3.76],[-w*k*.73,-3.76],[-w*k,-2.36],[-w*k,2.1]]
    slab(old?hull:red,outline(.85),0,h*.4)
    slab(old?wood:steel,outline(1),h*.37,h*.63)
    slab(old?oak:dark,outline(1.03),h,.066)
    slab(old?wood:silver,outline(.945),h+.066,.029)
    if(old){
      const masts=galley?b:a
      for(let j=0;j<masts;j++){
        const z=galley?(j-(masts-1)/2)*2-.45:(j-1)*2.02
        const height=galley?2.54:sailing&&j===1?4.65:3.74
        rod(hull,[0,h,z],[0,h+height,z],.081,.04)
        for(let i=0;i<(galley?1:j===1?3:2);i++){
          const length=(galley?2.53:2.86)-i*.61,y=h+(galley?2.16:1.76+i*1.14)
          rod(hull,[-length*.56,y,z],[length*.56,y,z],.044,.044)
          const sail=new T.PlaneGeometry(length,galley?1.5:1.03,20,10)
          const p=sail.attributes.position
          for(let k=0;k<p.count;k++)p.setZ(k,.27*Math.cos(pi*p.getX(k)/length)*Math.cos(pi*p.getY(k)/(galley?1.5:1.03)))
          sail.computeVertexNormals()
          mesh(sail,fit==='fire'&&i===0?red:white,0,y-(galley?.75:.55),z)
        }
        for(const s of side)rod(hull,[s*w,h,Math.min(2,z+.44)],[0,h+height*.94,z],.014)
        box(red,.23,h+height-.08,z,.51,.19,.026)
      }
      if(galley){
        rod(gold,[0,.23,3.83],[0,.17,4.97],.15,.016)
        for(const s of side)for(let i=0;i<13;i++){
          const z=i*.36-2.27
          for(let j=0;j<a;j++)rod(oak,[s*w*.84,.27+j*.17,z],[s*(1.21+j*.35),.051,z-.54],.017,.041,6)
          rod(red,[s*w,h+.015,z],[s*(w+.05),h+.015,z],.14)
          ball(gold,s*(w+.053),h+.015,z,.038,.05,.05)
        }
        if(fit==='cat'){
          box(hull,0,h+.25,2.22,.72,.44,.67)
          rod(oak,[0,h+.33,2.39],[0,h+1.23,1.58],.097)
          ball(dark,0,h+1.23,1.58,.22,.21,.21)
        }
      }else{
        box(hull,0,h+.27,-2.98,1.71,.56,1.39)
        box(oak,0,h+.57,-2.98,1.81,.079,1.43)
        rod(hull,[0,h,3.41],[0,h+.79,5.25],.079,.034)
        for(const s of side)for(let i=0;i<11;i++)for(let j=0;j<b;j++){
          box(black,s*w,h-.1-j*.162,.4*i-2.11,.066,.099,.18)
        }
      }
      if(fit==='fire')for(const s of side)for(let i=0;i<2;i++){
        tube(hull,s*w*.42,h+.25,2.34+i*.52,.184,.43,.21)
        tube(gold,s*w*.42,h+.47,2.34+i*.52,.23,.055)
        ball(red,s*w*.42,h+.5,2.34+i*.52,.18,.079,.18)
      }
    }else{
      const x=carrier?1.12:0,y=h+(carrier?.41:.1)
      if(carrier){
        const c=id==='angle-carrier'?steel:oak
        box(c,0,h+.21,0,3.31,.38,8.35,.17)
        const yaw=id==='angle-carrier'?-.19:0
        for(const s of side)box(white,-.4+.46*s,y,0,.044,.017,7.81).rotation.y=yaw
        for(let i=0;i<10;i++)box(white,-.4+(i-4.5)*.64*Math.sin(yaw),y,.64*(i-4.5),.05,.021,.28).rotation.y=yaw
        for(let i=0;i<5;i++){
          const z=i*.78-2.36
          box(dark,1,y+.14,z,.67,.06,.24)
          ball(silver,1,y+.15,z,.094,.1,.38)
        }
      }
      const c=b===0?steel:silver
      box(c,x,y+.31,0,carrier?.64:1.17,.57,1.75,.066)
      box(c,x,y+.8,.37,carrier?.49:.81,.55,.72,.061)
      box(glass,x,y+1,.37,carrier?.53:.87,.115,.75)
      box(c,x,y+1.11,.37,carrier?.56:.91,.089,.77)
      tube(dark,x,y+1.47,.37,.056,.96,.026)
      box(dark,x,y+1.8,.37,.85,.063,.071)
      if(!carrier){
        for(let i=0;i<b;i++){
          tube(dark,0,y+.87,-.34-i*.47,.148,.87)
          tube(black,0,y+1.29,-.34-i*.47,.16,.12)
        }
        for(let i=0;i<a;i++){
          const z=[2.5,-2.75,1.48,-1.69,3.32][i]
          const level=y+(i===2||i===3?.38:.23)
          tube(dark,0,level-.14,z,.31,.32)
          box(c,0,level,z,.73,.33,.69,.07)
          for(const s of side)rod(dark,[s*.14,level,z],[s*.14,level+.23,z+Math.sign(z)*1.03],.06,.044)
        }
        if(!b)for(let i=0;i<4;i++)for(const s of side)box(dark,s*.25,y+.031,-1.2-.26*i,.36,.065,.187)
      }
    }
  }else if(shape==='sub'){
    const early=id==='coastal-sub',big=id.includes('missile'),late=id.startsWith('silent')
    const r=big?.84:early?.51:.65
    ball(early?steel:dark,0,0,0,r,r*.86,4.25)
    box(early?steel:black,0,r*.99,.69,.46,.88,.93,.188)
    for(const s of side){
      tube(silver,.1*s,r+(.69+.08*s),.62,.043,.66)
      box(steel,s*.61,0,2.02,.92,.09,.38,.04)
    }
    if(big){
      box(dark,0,.48,-1.04,1.07,.59,3.41,.2)
      for(let i=0;i<7;i++)for(const s of side)tube(black,s*.22,.79,-.08-.36*i,.149,.061)
    }
    for(let i=0;i<2;i++)box(steel,0,0,-3.47,1.69,.097,.63,.04).rotation.z=i*pi/2+(late?.78:0)
    if(late)hoop(steel,0,0,-3.89,.38,.105)
    if(early)gun(0,.54,1.64,.054,.89,.12)
  }else if(shape==='turret'){
    const aa=id==='fixed-flak',c=aa?olive:silver
    tube(steel,0,.19,0,1.62,.39,1.47,12)
    tube(dark,0,.52,0,1.05,.29)
    box(c,0,1,0,1.25,.78,1.16,.11)
    if(aa){
      gun(0,1.2,0,.086,2.62,.66)
      for(let i=0;i<15;i++)ball(0x948264,1.29*Math.sin(i*.42),.49,1.29*Math.cos(i*.42),.29,.131,.29)
    }else if(id==='orbital-cannon'){
      for(const s of side){
        gun(.43*s,1.26,0,.169,2.96,.55)
        for(let i=0;i<6;i++)box(steel,.86*s,1.24,-.56+i*.19,.39,.69,.091)
      }
    }else{
      radar(0,1.95,-.16,.64)
      for(const s of side)for(let j=0;j<(id==='radar-flak'?2:4);j++)gun(s*(.73+.345*Math.floor(j/2)),.73+.39*(j%2),-.36,.151,1.93,id==='radar-flak'?.57:1.14)
    }
  }else if(shape==='building'){
    const hall=(x,z,w,d,h,c)=>{
      box(c,x,h/2,z,w,h,d,.06)
      box(dark,x,h+.037,z,w+.14,.12,d+.14)
      for(let j=0;j<4;j++)box(glass,x+(j-1.5)*w/4,h*.75,z+d/2,w*.19,h*.21,.037)
      box(steel,x,h*.26,z+d/2,w*.36,h*.51,.054)
      for(let j=1;j<=6;j++)box(dark,x,j*h*.071,z+d/2+.033,w*.36,.019,.016)
    }
    const gantry=(x,z,w,h)=>{
      for(const s of side){
        box(gold,x+s*w,h/2,z,.135,h,.17)
        box(dark,x+s*w,.14,z,.29,.26,.56)
      }
      box(gold,x,h,z,2*w+.42,.21,.22)
      rod(dark,[x+.28,h,z],[x+.28,h-.71,z],.028)
      hoop(steel,x+.28,h-.8,z,.105,.032)
    }
    if(id==='garrison'){
      box(0xb99d72,0,.071,0,4.58,.14,4.58)
      for(const s of side){
        box(wood,s*2,.66,0,.23,1.3,4)
        if(s<0)box(wood,0,.66,-2,4,1.3,.23)
        box(wood,1.44*s,.66,2,1.71,1.3,.23)
        for(const t of side){
          box(oak,s*2,1,t*2,.95,2,.95)
          box(hull,s*2,1.94,t*2,1.28,.21,1.28)
          tube(red,s*2,2.35,t*2,.99,.71,0,4).rotation.y=.785
        }
      }
      box(hull,0,1.42,2,1.63,.18,.39)
    }else if(id==='palisade'){
      for(let i=-9;i<=9;i++){
        const h=1.88+Math.sin(i)*.089
        tube(i%2?oak:wood,i*.24,h/2,0,.13,h,.12,8)
        tube(0xcd9b6b,i*.24,h+.14,0,.12,.28,0,8)
      }
      for(const y of [.5,1.49])box(hull,0,y,.145,4.55,.14,.12)
    }else if(id==='market'){
      box(0xa58a67,0,.05,0,4.1,.1,3.61)
      for(const x of [-1.12,1.12])for(const z of [-1,1]){
        for(const s of side)box(wood,x+.76*s,.64,z,.076,1.26,.08)
        box(oak,x,.41,z,1.61,.62,.75)
        for(let i=-3;i<=3;i++)box(i%2?white:x>0?red:blue,x+i*.24,1.28,z,.245,.07,1.21).rotation.x=.18
        for(let j=-2;j<=2;j++)ball(j%2?gold:red,x+j*.25,.81,z,.16,.18,.27)
      }
    }else if(id==='space-dock'||id==='naval-yard'){
      const space=id==='space-dock'
      hall(0,-1.81,4.3,1.24,1.24,space?white:steel)
      for(const s of side){
        box(dark,1.82*s,.21,.71,.83,.44,4.16)
        for(let j=0;j<6;j++)box(space?teal:gold,1.69*s,.47,-.74+.61*j,.43,.064,.21)
        if(space)hall(1.82*s,1.64,.76,.82,2.23,silver)
      }
      gantry(0,.12,1.79,space?3.11:2.53)
    }else if(id==='automated-farm'){
      box(dark,0,.12,0,4.69,.24,4.15)
      for(let i=-2;i<=2;i++){
        box(olive,i*.87,.41,0,.74,.43,3.88)
        for(let j=-4;j<=4;j++)ball(j%2?0x718743:0x566e37,i*.87,.63,j*.39,.33,.226,.183)
        for(let j=-3;j<=3;j++)hoop(silver,i*.87,.54,j*.57,.392,.024)
      }
      gantry(0,-.52,2.21,1.53)
    }else if(id==='missile-base'){
      box(steel,0,.25,0,4,.5,4)
      hall(-1.39,-1.07,1.03,1.59,1.69,silver)
      tube(dark,.47,.54,.42,1.075,.23)
      tube(white,.47,1.57,.42,.33,1.97)
      tube(red,.47,2.99,.42,.33,.89,0)
      gantry(.47,-.16,.61,2.79)
    }else if(id==='airfield'){
      box(steel,0,.051,0,6,.1,4.42)
      hall(-1.02,-1,3.26,2,1.31,silver)
      box(dark,-1.02,.68,.054,2.68,1.19,.071)
      hall(1.72,-1,.88,.94,2.15,white)
      box(glass,1.72,2.45,-1,1.36,.51,1.38,.11)
      box(dark,1.72,2.75,-1,1.47,.117,1.51)
      for(let i=-4;i<=4;i++)box(white,i*.65,.11,1.13,.37,.015,.07)
    }else if(id==='robot-lab'){
      hall(0,0,4,3,1.11,white)
      ball(glass,-.52,1.2,0,1.27,1.15,1.27)
      for(let i=0;i<6;i++)hoop(silver,-.52,1.2,0,1.28,.031).rotation.y=i*pi/6
      tube(steel,1.34,1.02,-.56,.39,2.09)
    }else{
      const robot=id==='robot-works'
      for(let i=-1;i<=1;i++){
        hall(i*1.47,0,1.43,3.21,robot?2.54:1.41,robot?white:0x994937)
        box(glass,i*1.47,robot?2.74:1.61,0,.91,.26,2.68,.112)
      }
      if(robot)gantry(0,1.89,1.94,3.48)
      else for(const s of side){
        tube(red,s*1.42,1.39,-1,.31,2.82,.19)
        tube(white,s*1.42,2.67,-1,.21,.14)
      }
    }
  }else if(shape==='spacecraft'){
    const fighter=id==='space-fighter',capital=id==='space-capital',carrier=id==='space-carrier',cargo=id==='space-transport'
    const l=fighter?1.69:capital||carrier?4:2.79
    if(!carrier)box(dark,0,0,0,1.21,.69,l*1.65,.21)
    for(const s of side){
      const x=s*(carrier?1.26:fighter?1.4:.97)
      const width=fighter?.53:1.04
      const nose=fighter?.92:capital?3:carrier?3.99:1.8
      box(silver,x,0,(nose-l)/2,width,.74,nose+l,.211)
      for(let j=0;j<4;j++)box(j===2?blue:white,x,.38,-l+.28+(j+.35)*(nose+l-.55)/4,width*.84,.102,(nose+l-.83)/4,.047)
      for(const d of [0,.08])rod(d?teal:dark,[x,0,-l-d],[x,0,-l-d-.09],width*(d?.28:.346))
      if(carrier){
        for(let j=-1;j<=1;j++){
          box(dark,.51*s,-.17,j*2.15,.42,.45,1.34,.067)
          box(teal,.31*s,-.1,j*2.15,.061,.16,.91)
        }
        box(steel,0,-.31,0,1.84,.14,7.77)
      }else if(cargo){
        for(let j=-1;j<=1;j++)box(j?gold:steel,1.39*s,-.25,j*1.31,.86,1.19,1.24,.13)
      }else if(fighter){
        slab(white,[[0,1.27],[s*1.94,-.66],[s*2.33,-1.47],[0,-.82]],0,.153)
        box(blue,s*1.45,.42,-.8,.084,.88,.63).rotation.z=-.49*s
      }else{
        for(let j=0;j<(capital?3:1);j++){
          tube(steel,x,.57,-.98+j*1.4,.32,.27)
          gun(x,.73,-.98+j*1.4,.075,.99,.21)
        }
      }
    }
    const z=carrier?-2.41:fighter?.43:.94
    box(white,0,.39,z,carrier?2.45:.87,.48,1.26,.17)
    ball(glass,0,.52,z+.176,.366,.331,.61)
    if(capital)for(let i=0;i<3;i++)box(steel,0,.51+i*.21,-1.27,1.39-i*.23,.231,1.84-i*.31)
  }else if(shape==='satellite'||shape==='station'){
    const station=shape==='station'
    tube(station?white:gold,0,0,0,.44,1.96,.44,12)
    if(station){
      hoop(steel,0,0,0,2.38,.33).rotation.x=pi/2
      for(let i=0;i<10;i++){
        const a=i*pi/5,x=Math.sin(a)*2.38,z=Math.cos(a)*2.38
        rod(silver,[0,0,0],[x,0,z],.081)
        box(i%2?white:blue,x,0,z,1.07,.77,.71,.18).rotation.y=a
      }
      tube(gold,0,1.08,0,.78,.29,.47)
    }else{
      rod(black,[0,0,0],[0,0,.81],.37)
      ball(glass,0,0,.79,.31,.31,.081)
      radar(0,1.41,0,.69)
      for(const s of side){
        rod(dark,[0,0,0],[2.91*s,0,0],.086)
        for(let i=0;i<6;i++)for(let j=-1;j<=1;j++){
          const m=box(0x24406d,s*(.84+.4*i),.327*j,-.133*j,.39,.336,.06)
          m.rotation.x=-.38
        }
      }
    }
  }else if(shape==='missile'){
    const r=id==='strategic-missile'?.56:.27
    tube(white,0,2.16,0,r,3.8)
    tube(r>.4?dark:red,0,4.84,0,r,1.56,0)
    tube(steel,0,.181,0,r*.83,.35,r*.61)
    for(let i=0;i<3;i++)tube(i?dark:gold,0,.51+i*1.43,0,r+.01,.12)
    if(r<.4)for(let i=0;i<4;i++){
      const a=i*pi/2
      box(red,.42*Math.sin(a),.88,.42*Math.cos(a),.063,.98,.46).rotation.set(.42,a,0,'YXZ')
    }
  }else if(shape==='meteor'){
    const g=new T.IcosahedronGeometry(1,7),p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const r=1+.12*Math.sin(6*x)*Math.cos(4*y)+.13*Math.cos(4*z)+.045*Math.sin(x*37+y*18+z*28)
      p.setXYZ(i,r*x,r*y*.79,r*z*.91)
    }
    g.computeVertexNormals()
    mesh(g,0x64554e)
  }else if(shape==='prop'){
    if(id==='aegean-tablet'){
      box(0xb46a42,0,.12,0,1.64,.24,2.09,.11)
      for(let i=0;i<8;i++)for(let j=0;j<6;j++){
        box(wood,(j-2.5)*.216,.239,(i-3.5)*.221,.056,.016,.131).rotation.y=Math.sin(i*31+j*6)
      }
      rod(hull,[.94,.131,-.94],[.79,.139,.82],.061,.014)
      tube(gold,-.51,.281,.62,.22,.11)
    }else if(id==='aegean-brazier'){
      for(let i=0;i<3;i++)tube(0x988369,0,.13+i*.25,0,1.22-i*.21,.25,1.22-i*.21,8)
      tube(dark,0,1,0,.36,.52,.78)
      for(let i=0;i<7;i++)tube(i%2?red:gold,.4*Math.sin(i),1.55,Math.cos(i)*.4,.18,.51+i*.071,0)
    }else if(id==='weavers-loom'){
      for(const s of side){
        box(wood,s,1,0,.14,2,.14)
        box(wood,s,.07,0,.2,.14,1.34)
        rod(oak,[-1.21,1+.75*s,0],[1.21,1+.75*s,0],.112)
      }
      box(blue,0,.77,0,1.61,1.01,.04)
      for(let i=-16;i<=16;i++)box(white,i*.05,1.52,0,.018,.55,.019)
    }else if(id==='weavers-cart'){
      box(wood,0,.67,0,1.61,.14,2.41)
      for(const s of side){
        rod(oak,[s*.53,.67,1],[s*.31,.47,2.82],.047)
        box(oak,s*.77,.86,0,.08,.41,2.43)
        for(const z of side){
          const x=s*.95,y=.49
          hoop(hull,x,y,z*.76,.49,.055).rotation.y=pi/2
          for(let j=0;j<6;j++)box(oak,x,y,z*.76,.048,.96,.04).rotation.x=j*pi/6
          rod(dark,[0,y,z*.76],[x*1.1,y,z*.76],.07)
        }
      }
      for(let i=-1;i<=1;i++)rod(i?blue:white,[i*.44,.96,-1],[i*.44,.96,1],.21)
    }else if(id==='salt-barrels'){
      for(let i=0;i<3;i++){
        const x=i===2?0:i-.5,z=i===2?.52:-.46
        tube(wood,x,.31,z,.351,.61,.43,16)
        tube(oak,x,.91,z,.43,.61,.351,16)
        for(const y of [.15,.59,1.06])tube(dark,x,y,z,y===.59?.44:.39,.068)
      }
      for(const s of side)ball(white,s*.73,.24,.63,.36,.24,.58)
    }else if(id==='salt-barrier'){
      for(const s of side)box(hull,s*1.51,.6,0,.21,1.21,.26)
      for(let i=0;i<13;i++)box(i%2?white:red,(i-7)*.32,1.15,.17,.32,.17,.14)
      box(dark,-2.14,.91,.17,.42,.42,.27)
    }else if(id.endsWith('bridge')){
      const rope=id==='andes-bridge'
      const rise=i=>rope?.0032*i*i:0
      for(let i=-12;i<=12;i++)box(rope?oak:silver,i*.26,1+rise(i),0,.246,.21,1.59)
      for(const s of side){
        if(!rope){
          for(let i=-1;i<=1;i+=2){
            const arch=mesh(new T.TorusGeometry(1.34,.19,8,36,pi),0x9d8b72,1.52*i,-.37,.56*s)
            arch.scale.y=.94
          }
        }
        for(let i=-12;i<=12;i+=2){
          box(rope?hull:steel,i*.26,1.34+rise(i),.71*s,.082,.64,.082)
          if(i<12)rod(rope?wood:steel,[i*.26,1.67+rise(i),.71*s],[(i+2)*.26,1.67+rise(i+2),.71*s],rope?.035:.078)
        }
        box(0x867865,3*s,rope?.71:.48,0,.57,rope?1.44:.96,1.85)
      }
    }else if(id==='road-mile'){
      box(steel,0,.17,0,1.07,.32,1.07,.062)
      tube(0xb9a689,0,1.25,0,.39,1.84,.359)
      for(let i=-1;i<=1;i++)box(hull,i*.12,1.57,.356,.023,.24,.037)
    }else if(id==='atoll-beacon'){
      for(let i=0;i<5;i++)tube(i%2?red:white,0,.38+.76*i,0,.94-.104*i,.76,.94-.104*(i+1),14)
      tube(dark,0,3.84,0,.82,.16)
      tube(glass,0,4.29,0,.51,.77,.51,10)
      tube(red,0,4.88,0,.68,.49,0)
      for(let i=0;i<10;i++)tube(steel,.52*Math.sin(i*pi/5),4.29,.52*Math.cos(i*pi/5),.03,.79)
    }else if(id==='dawn-relay'){
      tube(steel,0,.27,0,1.18,.54,.91,12)
      for(const s of side)rod(dark,[s*.48,.44,0],[s*.97,1.76,-.22],.11)
      radar(0,2.09,0,1.5)
      box(white,-1.41,.4,0,1.06,.81,.97,.061)
    }else throw Error('Missing prop '+id)
  }else if(shape==='dog'){
    ball(olive,0,.67,0,.215,.284,.56)
    ball(hull,0,.81,.33,.23,.33,.34)
    rod(wood,[0,.74,.24],[0,1.09,.53],.208,.165)
    ball(wood,0,1.11,.57,.181,.19,.231)
    rod(oak,[0,1.079,.61],[0,.99,.89],.127,.075)
    ball(black,0,.99,.894,.071,.061,.065)
    rod(wood,[0,.78,-.46],[0,.59,-.84],.105,.075)
    rod(wood,[0,.59,-.84],[0,.37,-1.14],.075,.03)
    for(const s of side){
      ball(black,s*.106,1.15,.736,.024,.021,.022)
      tube(hull,s*.121,1.31,.5,.08,.225,.005,7).rotation.z=-s*.18
      for(const t of side){
        const x=.14*s,z=t*.34
        rod(wood,[x,.66,z],[x,.32,z-.051],.112,.061)
        rod(oak,[x,.36,z-.051],[x,.07,z],.058,.047)
        ball(wood,x,.06,z+.042,.068,.061,.111)
      }
    }
  }else if(shape==='person'){
    const medic=id.startsWith('healer-'),agent=id==='stealth-agent',drop=id==='air-drop'
    const age={VIII:8,IX:9,X:10,XI:11,XIII:13}[epoch]
    const actor=person(!medic,agent?dark:medic?teal:olive,hash%3,agent?'laser':drop?'rifle':'musket',medic?'villager':drop?'marine':'musketeer',age)
    detail(actor,4)
    pose(actor,{id:hash%100,type:medic?'villager':'soldier'},1000,false)
    root.add(actor)
    if(medic||drop){
      box(age===13?teal:hull,0,1.21,-.19,.326,.398,.171,.061)
      box(wood,.12,.89,.169,.252,.183,.127,.026)
      rod(hull,[-.16,1.38,.09],[.19,.96,.196],.022)
      if(medic){
        ball(age===13?white:olive,0,1.717,-.009,.127,.077,.139)
        box(white,.121,.91,.239,.132,.066,.015)
        box(teal,.121,.91,.247,.037,.058,.012)
      }
      if(drop){
        mesh(new T.SphereGeometry(1.72,32,12,0,2*pi,0,pi/2),olive,0,2.98,0).scale.y=.45
        for(let i=0;i<12;i++){
          const a=i*pi/6
          rod(white,[1.72*Math.sin(a),2.98,1.72*Math.cos(a)],[Math.sign(Math.sin(a))*.18,1.39,0],.008)
        }
      }
    }
    if(agent)ball(teal,0,1.61,.106,.084,.019,.037)
  }else throw Error('Missing study '+id)
  return root
}
