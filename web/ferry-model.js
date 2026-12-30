import * as T from 'three'
import {finish} from './house.js'
import {kernel} from './kernel.js'

const {sin,cos,PI}=Math
const pitch=0x422c20,oak=0x955734,ash=0xc99761,copper=0xb06c44,brass=0xc09a56
const slate=0x58666d,port=0x16252c,steel=0x899799,ivory=0xd4caae,rope=0xb99d75
const metal=new T.MeshStandardMaterial({roughness:.55,metalness:.43,vertexColors:true,side:T.DoubleSide})
const trim=new T.MeshStandardMaterial({roughness:.75,vertexColors:true,side:T.DoubleSide})
const templates=new Map(),paint=new Map()

function surface(cols,rows,point){
  const g=new T.PlaneGeometry(1,1,cols,rows),p=g.attributes.position
  for(let i=0;i<p.count;i++)p.setXYZ(i,...point(p.getX(i)+.5,p.getY(i)+.5))
  g.computeVertexNormals()
  return g
}
function panel(w,x,y,z,width,height,depth,tint,material){
  w.add(new T.BoxGeometry(width,height,depth).translate(x,y,z),tint,material)
}

// The passenger deck, painted strakes and gunwales share a longitudinal
// profile. The last hull has a square bow, with a folded steel loading ramp.
function hull(w,d,level){
  const half=[0,1.90,2.06,2.20,2.34,2.44][level]
  const beam=[0,.47,.52,.62,.58,.64][level]
  const deck=[0,.22,.25,.40,.39,.39][level]
  const steelHull=level>=4,wood=finish('wood'),mat=steelHull?metal:wood
  const rise=t=>deck+t**6*(level===5?.04:t<0?.12:.17)
  const width=t=>beam*(level===5?1-.19*t**6:Math.max(.006,1-t*t)**(t<0&&level>=3?.32:.61))
  const planks=steelHull?[0x693931,0x793f35,port,slate,0x69797b,steel,port]:
    [pitch,0x713b24,oak,0x845030,0x995c34,ash,pitch]
  for(const s of [-1,1]){
    for(const [i,tint] of planks.entries()){
      w.add(surface(24,2,(a,b)=>{
        const t=2*a-1,u=(i+b)/planks.length
        return [s*width(t)*(.28+.72*sin(1.59*u)),u*(rise(t)+.28)-.28,t*half*(.94+.06*u)]
      }),i===5?0xffffff:tint,i===5?trim:mat)
    }
    const rail=t=>[s*width(t),rise(t)+.025,t*half]
    for(let i=-10;i<10;i++)d.spar(rail(i/10),rail((i+1)/10),.021,steelHull?steel:ash,mat)
    if(level>2)for(let i=-7;i<=7;i++){
      const point=j=>[s*width(j/10),rise(j/10)+.17,j*half/10]
      d.spar(rail(i/10),point(i),.01,steelHull?steel:oak,mat)
      if(i<7)d.spar(point(i),point(i+1),.009,steelHull?steel:brass,mat)
    }
  }
  for(const s of [-1,1]){
    w.add(surface(1,10,(a,u)=>[width(s)*(a*2-1)*(.28+.72*sin(1.59*u)),
      u*(rise(s)+.28)-.28,s*half*(.94+.06*u)]),steelHull?slate:pitch,mat)
  }
  for(let i=0;i<10;i++)w.add(surface(24,1,(a,b)=>{
    const t=2*a-1
    return [width(t)*((i+b)*.2-1),rise(t),half*t]
  }),steelHull?(i%2?slate:0x617074):(i%2?ash:0xb68251),mat)
  return {half,deck,beam,width,rise}
}

function sail(w,d,cloth,z,deck,top,radius,tiers){
  w.spar([0,deck,z],[0,top+.15,z],.033,pitch)
  const height=(top-deck-.46)/tiers
  for(let i=0;i<tiers;i++){
    const y=top-i*height,r=radius*(1-.23*(tiers-i-1))
    w.spar([-r-.06,y,z-.19*r],[r+.06,y,z+.19*r],.021,oak)
    for(let j=0;j<9;j++){
      const dyed=j===1||j===7
      w.add(surface(2,7,(a,b)=>{
        const u=(j+a)*2/9-1,x=u*r*(1-.13*b)
        return [x,y-height*(1-b)*(.86+.08*u*u),z+.19*x+.027+sin(PI*b)*(.34-.15*u*u)*r+.011*sin(PI*a)]
      }),dyed?0xffffff:j%2?0xead8b4:0xd9c298,dyed?trim:cloth)
    }
  }
  for(const s of [-1,1]){
    d.line([0,top+.11,z],[s*.14,top*.6,z-.17],[s*.38,deck,z-.34],.009,rope)
    d.line([s*radius,top-height*(tiers-1),z+s*.19*radius],[s*.72,deck+.48,z+.24],[s*.37,deck,z+.37],.01,rope)
  }
}
function ancient(w,d,cloth,workshop,shape,level){
  const {deck,half,beam,width}=shape,bronze=level===2
  sail(w,d,cloth,bronze?-.33:.25,deck,bronze?2.16:1.88,.84,1)
  if(bronze)sail(w,d,cloth,.94,deck,1.69,.55,1)
  for(const s of [-1,1]){
    w.line([0,deck,s*half*.86],[0,.91,s*(half+.13)],[0,.78,s*(half-.13)],.045,oak)
    d.add(new T.TorusGeometry(.065,.015,5,10).rotateY(PI/2).translate(0,.64,s*(half-.053)),bronze?brass:copper,metal)
    w.spar([s*.25,deck,-1.23],[s*.25,deck+.51,-1.23],.021,pitch)
    w.spar([s*.33,deck,-.71],[s*.33,deck+.51,-.71],.021,pitch)
    for(let i=0;i<7;i++){
      const t=i*.18-.56
      d.spar([s*width(t),deck-.07,t*half],[s*width(t),deck+.1,t*half],.024,bronze?brass:copper,metal)
    }
  }
  w.add(surface(8,3,(a,b)=>[(a-.5)*.81,deck+.49+.11*sin(a*PI)-.035*sin(b*PI),-1.39+.81*b]),0xc89b68,cloth)
  const oars=[]
  for(const side of [-1,1]){
    const moving=workshop()
    for(let i=0;i<(bronze?6:5);i++){
      const z=-.49+i*.28
      if(side===1)panel(d,0,deck+.065,z,width(z/half)*1.95,.05,.15,oak)
      moving.spar([-side*.24,.113,z],[side*.54,-.27,z],.016,ash)
      moving.add(new T.SphereGeometry(1,8,4).scale(.156,.011,.05).rotateZ(-side*.45).translate(side*.57,-.277,z),oak)
    }
    const gear=moving.finishBatch()
    gear.position.set(side*(beam-.042),deck+.08,0)
    gear.name=side<0?'port-oars':'starboard-oars'
    oars.push(gear)
  }
  return oars
}

function imperial(w,d,cloth,workshop,{deck,half}){
  sail(w,d,cloth,-.36,deck,2.83,.98,2)
  sail(w,d,cloth,.95,deck,2.24,.75,2)
  w.spar([0,deck,1.18],[0,deck+.63,half+.39],.035,ash)
  d.line([0,2.36,.95],[0,1.59,1.79],[0,deck+.63,half+.39],.012,rope)
  w.add(surface(7,5,(a,b)=>[.16*sin(PI*a)*sin(PI*b),deck+.43+.18*a+1.23*(1-a)*b,1.11+a*(half-.75)]),ivory,cloth)
  panel(w,0,deck+.19,-1.38,.84,.38,.86,oak)
  panel(w,0,deck+.4,-1.38,.93,.05,.92,ash)
  for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      const z=-1.69+i*.154
      panel(d,s*.426,deck+.21,z,.022,.14,.118,port,metal)
      panel(d,s*.445,deck+.21,z,.014,.15,.013,brass,metal)
    }
    panel(w,s*.45,deck+.32,-1.38,.04,.055,.87,0xffffff,trim)
    d.spar([s*.37,deck+.4,-1.74],[s*.37,deck+.61,-1.74],.02,oak)
    d.spar([s*.37,deck+.61,-1.74],[s*.37,deck+.61,-1.03],.019,oak)
    d.spar([s*.37,deck+.4,-1.03],[s*.37,deck+.61,-1.03],.02,oak)
  }
  for(let j=0;j<2;j++){
    const z=.06+j*.42
    panel(w,0,deck+.048,z,.79,.095,.35,pitch)
    for(let i=-3;i<=3;i++)panel(d,i*.1,deck+.104,z,.086,.02,.31,ash)
  }
  w.spar([0,deck+.4,-1.75],[0,deck+1.03,-1.75],.018,ash)
  const flag=workshop()
  flag.add(surface(9,3,(a,b)=>[.057*sin(8*a),.256*b-.07*a,-.55*a]),0xffffff,trim)
  const gear=flag.finishBatch()
  gear.position.set(0,deck+.76,-1.75)
  gear.name='ensign'
  return [gear]
}

function powered(w,d,workshop,{half,deck,width},level){
  const advanced=level===5,z=advanced?-.64:-.78,wall=advanced?0x858f86:ivory
  const block=(batch,x,y,z,sx,sy,sz,tint)=>panel(batch,x,deck+y,z,sx,sy,sz,tint,metal)
  block(w,0,.2,z,.86,.40,.96,wall)
  block(w,0,.44,z+.17,.96,.08,.56,slate)
  block(w,0,.53,z+.17,.80,.14,.48,port)
  block(w,0,.635,z+.17,.89,.075,.53,wall)
  for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      block(d,s*.434,.27,z+(i-2)*.163,.015,.082,.11,port)
      block(d,s*.08*i,.54,z+.42,.018,.17,.018,wall)
    }
    for(let i=-6;i<=6;i++){
      const t=i*.115
      d.add(new T.CircleGeometry(.032,8).rotateY(PI/2).translate(s*width(t)*1.007,deck-.087,half*t),port,metal)
    }
    w.spar([s*.22,deck+.65,z+.16],[0,deck+1.24,z+.02],.018,steel,metal)
    w.spar([s*.31,deck+.93,z+.08],[0,deck+.93,z+.08],.014,slate,metal)
    for(let i=0;i<3;i++)d.add(new T.TorusGeometry(.065,.017,6,12).rotateY(PI/2).translate(s*.454,deck+.145,z-.25+i*.23),0xbb5427,metal)
  }
  const motion=workshop()
  if(advanced){
    block(w,0,.095,1.05,1.03,.19,2.52,slate)
    for(const s of [-1,1]){
      block(w,s*.491,.237,1.03,.115,.23,2.61,steel)
      block(w,s*.49,.361,1.03,.108,.022,2.56,0xffffff)
      for(let j=0;j<7;j++)block(d,s*.362,.2,.11+j*.302,.15,.022,.268,port)
      w.spar([s*.47,deck+.33,1.54],[s*.46,deck+.68,2.36],.035,steel,metal)
      w.spar([s*.35,deck,-1.91],[s*.35,deck+.55,-1.81],.108,slate,metal)
      w.spar([s*.35,deck+.55,-1.81],[s*.35,deck+.61,-1.80],.11,port,metal)
    }
    block(w,0,.39,half-.053,.98,.59,.071,wall)
    for(let i=-4;i<=4;i++)block(d,i*.106,.39,half-.01,.033,.565,.046,slate)
    motion.add(new T.BoxGeometry(.61,.084,.093),ivory,metal)
    const gear=motion.finishBatch()
    gear.name='radar'
    gear.position.set(0,deck+1.27,z+.02)
    return [gear]
  }
  w.spar([0,deck,-1.55],[0,deck+.8,-1.66],.168,slate,metal)
  w.spar([0,deck+.8,-1.66],[0,deck+1,-1.687],.169,port,metal)
  w.spar([0,deck+.61,-1.635],[0,deck+.8,-1.66],.17,0xffffff,trim)
  for(const z of [.07,.75,1.4]){
    block(w,0,.091,z,.72,.18,.52,slate)
    for(let i=-2;i<=2;i++)block(d,i*.138,.19,z,.125,.026,.495,steel)
  }
  w.spar([0,deck,.4],[0,deck+1.33,.4],.028,steel,metal)
  w.spar([0,deck+.16,.4],[0,deck+.97,1.61],.035,brass,metal)
  d.line([0,deck+1.33,.4],[0,deck+1.12,1.05],[0,deck+.97,1.61],.008,port)
  motion.spar([0,0,0],[0,-.43,0],.011,port,metal)
  motion.add(new T.TorusGeometry(.046,.016,5,10,PI*1.6).translate(0,-.46,0),brass,metal)
  const gear=motion.finishBatch()
  gear.name='cargo-hook'
  gear.position.set(0,deck+.97,1.61)
  return [gear]
}

function build(level,workshop,cloth){
  const w=workshop(),d=workshop()
  const shape=hull(w,d,level)
  const gear=level<=2?ancient(w,d,cloth,workshop,shape,level):
    level===3?imperial(w,d,cloth,workshop,shape):powered(w,d,workshop,shape,level)
  const rig=w.finishBatch(),detail=d.finishBatch()
  rig.name='transport-'+level
  rig.userData.ferryLevel=level
  detail.name='ferry-detail'
  detail.add(...gear)
  rig.add(detail)
  return rig
}

export function ferry(level,team,workshop,cloth){
  if(!templates.has(level))templates.set(level,build(level,workshop,cloth))
  if(!paint.has(team)){
    const material=trim.clone()
    material.color.set(team)
    paint.set(team,material)
  }
  const root=new T.Group(),rig=templates.get(level).clone()
  rig.traverse(m=>{if(m.material===trim)m.material=paint.get(team)})
  root.add(rig)
  return root
}

export function ferryPose(rig,e,t,distance,lite){
  const detail=rig.children.at(-1)
  detail.visible=!!kernel.ferry_detail(distance,lite)
  if(!detail.visible)return
  const gear=detail.children.at(-1)
  switch(rig.userData.ferryLevel){
    case 1:
    case 2:{
      const active=e.order?.type==='move'||e.order?.type==='land'
      const stroke=sin(t*3.1)*(active?.21:.018)
      const lift=.12*cos(t*3.1)*(active?1:.1)
      // Mirrored oar banks pivot at the gunwales, never at the keel.
      detail.children.at(-2).rotation.set(0,-stroke,-lift)
      gear.rotation.set(0,stroke,lift)
      break
    }
    case 3:gear.rotation.y=.27*sin(t*3)+.12*sin(t*4.2);break
    case 4:gear.rotation.z=.14*sin(t*1.9);break
    case 5:gear.rotation.y=t*1.43;break
  }
}
