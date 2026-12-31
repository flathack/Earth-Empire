import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {kernel} from './kernel.js'
import {sections} from './mount-shapes.js'
import {surface,finishes} from './garment.js'

// Adult operator scale matching standing citizens and soldiers (~1.73-1.76 m).
const scale=1.15,armLength=.29*scale,legLength=.38*scale

// Each rigid bone is a shared coloured mesh. Keep ordinary meshes here so
// mountCrowd can instance the same joints of different operators together.
const shapes=new Map()
function outfit(team,heavy,level){
  const key=[team,heavy,level].join(':')
  if(shapes.has(key))return shapes.get(key)
  const skin=0xbb805b,leather=0x5d3925,sand=0xcfb992,hair=0x412c20,brass=0xc8a261
  const tunic=heavy?0x655143:0x9d7751
  const near=level===0,far=level===2,n=[10,7,5][level]
  const pieces=[]
  function part(geo,color,kind){
    const c=new T.Color(color)
    const rgb=[],finish=[]
    for(let i=0;i<geo.attributes.position.count;i++){
      const light=.91+.09*geo.attributes.normal.getY(i)
      rgb.push(light*c.r,light*c.g,light*c.b)
      finish.push(...finishes[kind])
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    geo.setAttribute('finish',new T.Float32BufferAttribute(finish,3))
    pieces.push(geo)
  }
  function rings(color,kind,rows,count=n){
    part(sections(rows.map(([y,w,d,z=0])=>[y,w,d,z]),count),color,kind)
  }
  function oval(color,kind,x,y,z,w,h,d){
    part(new T.SphereGeometry(1,near?7:5,near?4:3).scale(w,h,d).translate(x,y,z),color,kind)
  }
  const done=(sx=scale,sy=scale,sz=scale)=>{
    const geo=mergeGeometries(pieces.splice(0))
    return geo.scale(sx,sy,sz)
  }
  rings(tunic,'cloth',[[-.125,0,0],[-.124,.197,.143],[-.03,.184,.135],[.125,.132,.102],
    [.24,.147,.115],[.361,.187,.134],[.431,.197,.107],[.474,.136,.092],[.505,.061,.063],[.51,0,0]])
  rings(team,'cloth',[[-.113,.198,.144],[-.075,.193,.142]])
  rings(leather,'leather',[[.045,.168,.126],[.106,.151,.117]])
  if(!far){
    rings(team,'cloth',[[.463,.16,.102],[.488,.114,.089],[.501,.08,.076]])
    oval(brass,'metal',0,.076,.124,.038,.031,.011)
    if(near){
      part(new T.BoxGeometry(.061,.464,.033).rotateZ(-.61).translate(.005,.281,.112),leather,'leather')
      oval(brass,'metal',.097,.41,.141,.032,.031,.011)
      oval(leather,'leather',-.153,.026,.072,.054,.072,.043)
    }
  }
  rings(skin,'skin',[[.468,.068,.071],[.568,.061,.066,.031]])
  const torso=done()
  rings(skin,'skin',[[-.095,.032,.042,.044],[-.076,.063,.078,.028],[-.022,.08,.094,.014],
    [.051,.083,.101],[.1,.059,.073],[.114,0,0]])
  rings(hair,'hair',[[.035,.087,.105],[.087,.085,.107],[.121,.064,.083],[.146,0,0]])
  if(!far){
    rings(hair,'hair',[[-.109,.021,.029,.054],[-.077,.07,.081,.027],[-.046,.078,.092,.02]])
    oval(skin,'skin',0,-.013,.105,.017,.031,.019)
    for(const s of [-1,1]){
      oval(hair,'hair',s*.034,.01,.101,.027,.009,.009)
      if(near)oval(skin,'skin',s*.079,-.014,-.011,.016,.028,.021)
    }
  }
  if(heavy){
    rings(0x675e55,'metal',[[.021,.106,.13],[.045,.099,.114],[.108,.085,.103],[.153,.048,.061],[.17,0,0]])
    if(!far)rings(brass,'metal',[[.022,.107,.131],[.037,.103,.124]])
  }else rings(team,'cloth',[[.026,.091,.11],[.061,.093,.113]])
  const head=done()
  // Limbs extend down local -Y, with the length normalised to one joint span.
  rings(skin,'skin',[[-1.09,0,0],[-1,.05,.052],[-.56,.061,.067],[-.42,.061,.066]])
  rings(sand,'cloth',[[-.63,.068,.078],[-.5,.075,.08],[-.06,.084,.093],[.12,.071,.074],[.23,0,0]])
  if(!far)rings(team,'cloth',[[-.61,.07,.08],[-.48,.078,.083]])
  const upper=done(scale,1,scale)
  rings(skin,'skin',[[-1,.038,.042],[-.51,.055,.054],[-.28,.062,.059],[0,.049,.048],[.113,0,0]])
  if(!far)rings(leather,'leather',[[-.895,.044,.047],[-.55,.058,.059]])
  const lower=done(scale,1,scale)
  oval(0x805031,'leather',0,.008,0,.056,.055,.067)
  if(near)for(const z of [-.04,-.015,.01,.035])oval(leather,'leather',0,-.016,z,.056,.028,.016)
  const hand=done()
  rings(0x786043,'cloth',[[-1.08,0,0],[-1,.055,.059],[-.733,.072,.079],[-.22,.094,.096],[0,.087,.088]])
  const thigh=done(scale,1,scale)
  rings(leather,'leather',[[-1,.049,.051],[-.65,.054,.057],[-.36,.069,.074],[-.12,.06,.064],[0,.052,.059]])
  if(!far)rings(0x916b42,'leather',[[-.39,.072,.076],[-.275,.069,.073]])
  const calf=done(scale,1,scale)
  rings(0x493122,'leather',[[0,0,0],[0,.058,.124,.046],[.049,.059,.12,.046],[.087,.052,.085,.021],[.129,.048,.051],[.137,0,0]])
  const shoe=done()
  const kit={torso,head,upper,lower,hand,thigh,calf,shoe}
  shapes.set(key,kit)
  return kit
}

const down=new T.Vector3(0,-1,0)
function limb(mesh,start,end,axis){
  mesh.position.copy(start)
  axis.subVectors(end,start)
  mesh.scale.y=axis.length()
  mesh.quaternion.setFromUnitVectors(down,axis.normalize())
}

// Equal-length two-link solve. The projected pole chooses the bending plane,
// with the grip and planted boot fixed before calculating the middle joint.
function joint(a,b,pole,length,axis){
  axis.subVectors(b,a)
  const span=axis.lengthSq()
  pole.addScaledVector(axis,-pole.dot(axis)/span).setLength(Math.sqrt(Math.max(0,length*length-span*.25)))
  return pole.addScaledVector(a,.5).addScaledVector(b,.5)
}

function operator(body,side,kit){
  const root=new T.Group()
  root.name=side<0?'ram-operator-left':'ram-operator-right'
  body.add(root)
  const pieces=[]
  function mesh(bone){
    const m=new T.Mesh(kit[bone],surface)
    m.name='crew-'+bone
    m.castShadow=m.receiveShadow=true
    root.add(m)
    pieces.push([m,bone])
    return m
  }
  const torso=mesh('torso'),head=mesh('head')
  const limbs=[-1,1].map(s=>({s,upper:mesh('upper'),lower:mesh('lower'),hand:mesh('hand'),
    thigh:mesh('thigh'),calf:mesh('calf'),shoe:mesh('shoe')}))
  const axis=new T.Vector3(),a=new T.Vector3(),pole=new T.Vector3(),b=new T.Vector3()
  function detail(next){for(const [m,bone] of pieces)m.geometry=next[bone]}
  function pose(stride,effort,y,z){
    const wave=stride+side*.64
    const bob=effort*(-.024*Math.cos(2*wave)-.04)
    const lean=.115+.16*effort+.34*z
    torso.position.set(side*(1.14+.018*effort*Math.sin(wave)),.875+bob,-.224+(.39-.26*effort)*z)
    torso.rotation.set(lean,-side*.82,0,'YXZ')
    function local(p,x,y,z){
      return p.set(x,y,z).applyQuaternion(torso.quaternion).add(torso.position)
    }
    local(head.position,0,.604*scale,.04*scale)
    head.rotation.set(.16-.2*z,-side*.51,0,'YXZ')
    for(const {s,upper,lower,hand,thigh,calf,shoe} of limbs){
      local(a,s*.171*scale,.414*scale,0)
      hand.position.set(side*.82,y+.11,z+(s===side?.11:-.28))
      joint(a,hand.position,pole.set(side*.16+s*.35,-1,-.65),armLength,axis)
      limb(upper,a,pole,axis)
      limb(lower,pole,hand.position,axis)
      // During the stance half, the planted sole retreats exactly 0.6 m.
      const phase=(wave/(2*Math.PI)+2+(s>0?.5:0))%1
      const t=2*phase-1
      const travel=t<=0?-.3-.6*t:-.3*Math.cos(Math.PI*t)
      const lift=t<=0?0:.113*Math.sin(Math.PI*t)**2
      shoe.position.set(1.14*side+s*.128,lift*effort,-.224+(1-effort)*s*side*.115+effort*travel)
      shoe.rotation.y=-side*(.4-effort*.3)
      local(a,s*.09*scale,0,0)
      b.copy(shoe.position);b.y+=.084*scale
      joint(a,b,pole.set(-side*.28+s*.23,0,1),legLength,axis)
      limb(thigh,a,pole,axis)
      limb(calf,pole,b,axis)
    }
  }
  return {detail,pose}
}

export function ramCrew(body,team,heavy){
  let level=0
  const kit=outfit(team,heavy,level)
  const men=[-1,1].map(s=>operator(body,s,kit))
  return (distance,lite,stride,effort,y,z)=>{
    const next=kernel.mount_detail(distance,level,lite)
    if(next!==level){
      level=next
      for(const man of men)man.detail(outfit(team,heavy,level))
    }
    for(const man of men)man.pose(stride,effort,y,z)
  }
}
